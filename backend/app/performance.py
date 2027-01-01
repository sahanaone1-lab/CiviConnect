"""Small, process-local caches. Never store a signed URL or serve unscoped media."""

from concurrent.futures import ThreadPoolExecutor
from collections import OrderedDict
from datetime import datetime
from io import BytesIO
from threading import Lock
from time import monotonic
from urllib.parse import unquote, urlsplit
from PIL import Image, ImageOps
from fastapi import HTTPException
from .services import s3_storage as s3
from .core.supabase_client import get_config, get_supabase_admin_client

reads = ThreadPoolExecutor(max_workers=10, thread_name_prefix="feed")


class Cache:
    def __init__(self, capacity, lifetime, size=lambda _: 1):
        self.capacity, self.lifetime, self.size = capacity, lifetime, size
        self.items = OrderedDict()
        self.used = 0
        self.lock = Lock()

    def get(self, key):
        with self.lock:
            if key in self.items:
                expiry, value = self.items[key]
                if expiry > monotonic():
                    self.items.move_to_end(key)
                    return value
                self.used -= self.size(self.items.pop(key)[1])

    def put(self, key, value):
        with self.lock:
            if key in self.items:
                self.used -= self.size(self.items.pop(key)[1])
            self.items[key] = (monotonic() + self.lifetime, value)
            self.used += self.size(value)
            while self.used > self.capacity:
                self.used -= self.size(self.items.popitem(last=False)[1])

    def delete(self, key):
        with self.lock:
            if key in self.items:
                self.used -= self.size(self.items.pop(key)[1])

    def clear(self):
        with self.lock:
            self.items.clear()
            self.used = 0


paths = Cache(8000, 45)
sessions = Cache(256, 60)
complaint_meta = Cache(1000, 60)
lookup = Cache(8, 120)
profiles = Cache(1, 30)
blobs = Cache(48 * 1024 * 1024, 900, len)
locks = [Lock() for _ in range(32)]


def rows(query_factory, chunk=500):
    result = []
    while True:
        batch = query_factory().range(len(result), len(result) + chunk - 1).execute().data or []
        result.extend(batch)
        if len(batch) < chunk:
            return result


def reference(table, columns):
    data = lookup.get(table)
    if data is None:
        data = rows(lambda: get_supabase_admin_client().table(table).select(columns).order("id"))
        lookup.put(table, data)
    return data


def public_profiles():
    s3_query = "id,username,full_name,ward_id,role,department_id,is_demo,bio,locality,created_at,profile_image,profile_image_provider,profile_image_key,profile_thumbnail_key,profile_image_version,followers:user_follows!user_follows_following_id_fkey(count),following:user_follows!user_follows_follower_id_fkey(count)"
    data = profiles.get("all")
    if data is None:
        data = rows(
            lambda: get_supabase_admin_client().table("public_profiles").select(s3_query).order("id")
        )
        profiles.put("all", data)
    return data


def object_path(bucket, reference):
    """Accept legacy project URLs without using their expiring token or fetching external URLs."""
    try:
        parsed = urlsplit(reference.strip())
    except ValueError as exc:
        raise HTTPException(404, "Photo not found.") from exc
    path = parsed.path.lstrip("/")
    if parsed.netloc and parsed.hostname != get_config().host:
        raise HTTPException(404, "Photo not found.")
    if path.startswith("storage/v1/object/"):
        parts = path.split("/", 5)
        if len(parts) != 6 or parts[3] not in ("public", "sign", "authenticated") or parts[4] != bucket:
            raise HTTPException(404, "Photo not found.")
        path = unquote(parts[5])
    elif parsed.scheme or parsed.netloc:
        raise HTTPException(404, "Photo not found.")
    else:
        path = path.removeprefix(bucket + "/")
    if not path or "\\" in path or any(p in (".", "..", "") for p in path.split("/")):
        raise HTTPException(404, "Photo not found.")
    return path


def media(bucket, path, width):
    path = s3.validate_object_key(path)
    if s3.is_private_key(path):
        raise HTTPException(403, "Private attachment.")
    key = (bucket, path, width)
    with locks[hash((bucket, path)) % len(locks)]:
        output = blobs.get(key)
        if output is not None:
            return output
        raw = blobs.get((bucket, path, 0))
        if raw is None:
            try:
                raw = s3.download_bytes(path)
            except Exception as exc:
                raise HTTPException(503, "Photo unavailable. Please retry.") from exc
            blobs.put((bucket, path, 0), raw)
        if not width:
            return raw
        try:
            with Image.open(BytesIO(raw)) as source:
                if source.width * source.height > 20_000_000:
                    raise ValueError()
                source.thumbnail((width, width), Image.Resampling.LANCZOS)
                out = BytesIO()
                ImageOps.exif_transpose(source).save(out, "WEBP", quality=78, method=3)
                output = out.getvalue()
        except (ValueError, OSError, Image.DecompressionBombError) as exc:
            raise HTTPException(422, "Preview unavailable.") from exc
        blobs.put(key, output)
        return output


def scoped(query, user):
    """Mirror department/ward visibility before pagination and aggregation."""
    query = query.is_("deleted_at", "null")
    if not user["staff"]:
        return query.or_("is_public.eq.true,user_id.eq." + user["id"])
    if user["admin"] or user["supervisor"]:
        return query
    scope = [
        f"{field}.eq.{user['profile'][field]}"
        for field in ("department_id", "ward_id")
        if user["profile"].get(field)
    ]
    return query.or_(",".join(scope)) if scope else query.is_("id", "null")


def statistics(records, uid):
    """One record per complaint. Resolution credit belongs to its latest submitter."""
    handled = solved = progress = pending = awaiting = confirmed = 0
    durations = []
    for r in records:
        assigned = r.get("assigned_officer_id")
        events = r["complaint_updates"]
        work = [
            e
            for e in events
            if e["event_type"]
            in ("viewed", "in_progress", "remark", "completed", "photo", "awaiting", "assigned", "priority")
        ]
        mine = assigned == uid or any(e["actor_id"] == uid for e in work)
        if not mine:
            continue
        handled += 1
        status = r["status"]
        active = status not in ("Awaiting Citizen Confirmation", "Confirmed Resolved")
        if active:
            # An unassigned department queue has no owner column. Use the most
            # recent work stage so an older reviewer does not share pending credit.
            stages = [
                e
                for e in work
                if e["event_type"] in ("viewed", "in_progress", "completed", "awaiting", "assigned")
            ]
            latest = max(
                stages or [e for e in work if e["event_type"] == "remark"],
                key=lambda e: e["created_at"],
                default=None,
            )
            responsible = (
                assigned == uid
                if assigned
                else bool(latest and latest["event_type"] != "assigned" and latest["actor_id"] == uid)
            )
            pending += int(responsible)
            progress += int(responsible and status == "In Progress")
            continue
        last = max(
            (e for e in work if e["event_type"] in ("completed", "awaiting")),
            key=lambda e: e["created_at"],
            default=None,
        )
        if last and last["actor_id"] == uid:
            solved += 1
            awaiting += int(status == "Awaiting Citizen Confirmation")
            confirmed += int(status == "Confirmed Resolved")
            durations.append(
                max(
                    0,
                    (
                        datetime.fromisoformat(last["created_at"])
                        - datetime.fromisoformat(r["submitted_at"])
                    ).total_seconds()
                    / 3600,
                )
            )
    return dict(
        handled=handled,
        solved=solved,
        progress=progress,
        pending=pending,
        awaiting=awaiting,
        confirmed=confirmed,
        averageHours=sum(durations) / len(durations) if durations else None,
    )
