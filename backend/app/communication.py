"""Complaint communication. Browser roles have no direct access to private rows."""

import base64
import logging
from datetime import datetime, timezone
from uuid import UUID
from fastapi import Response, Depends, HTTPException, BackgroundTasks
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from postgrest.exceptions import APIError
from . import api, performance as perf
from .core.supabase_client import get_supabase_admin_client as db
from .services import s3_storage as s3

logger = logging.getLogger(__name__)
router = api.router
channels = perf.Cache(500, 120)
_MISSING_SCHEMA_CODES = ("PGRST205", "42P01", "PGRST204", "42703")


def _schema_unavailable(exc: APIError, feature: str) -> None:
    if exc.code in _MISSING_SCHEMA_CODES:
        raise HTTPException(
            503,
            f"{feature} requires database migration 010_communication.sql to be applied.",
        ) from exc
    raise exc


def inbox(uid):
    cached = channels.get(uid)
    if cached is not None:
        return cached
    try:
        rows = db().table("inbox_channels").select("topic").eq("user_id", uid).execute().data
    except APIError as exc:
        if exc.code not in ("PGRST205", "42P01"):
            raise
        rows = []
    topic = rows[0]["topic"] if rows else ""
    channels.put(uid, topic)
    return topic


def now():
    return datetime.now(timezone.utc).isoformat()


def _load_complaint_meta(rid: str):
    cached = perf.complaint_meta.get(rid)
    if cached is not None:
        return cached
    rows = (
        db()
        .table("complaints")
        .select(
            "id,user_id,department_id,ward_id,assigned_officer_id,complaint_number,title,is_public,deleted_at"
        )
        .eq("id", rid)
        .is_("deleted_at", "null")
        .execute()
        .data
    )
    if not rows:
        return None
    meta = rows[0]
    perf.complaint_meta.put(rid, meta)
    return meta


def report(rid, user, *, use_cache: bool = True):
    rid_str = str(rid)
    if use_cache:
        meta = _load_complaint_meta(rid_str)
        if not meta or meta.get("deleted_at") or not api._visible(user, meta):
            raise HTTPException(404, "Complaint unavailable.")
        return meta
    rows = (
        perf.scoped(
            db()
            .table("complaints")
            .select("id,user_id,department_id,ward_id,assigned_officer_id,complaint_number,title,is_public"),
            user,
        )
        .eq("id", rid_str)
        .execute()
        .data
    )
    if not rows:
        raise HTTPException(404, "Complaint unavailable.")
    meta = rows[0]
    perf.complaint_meta.put(rid_str, dict(meta, deleted_at=None))
    return meta


def _account_names() -> dict[str, str]:
    try:
        return {p["id"]: p["full_name"] for p in perf.public_profiles()}
    except Exception:  # noqa: BLE001
        return {}


def comment(row, accounts, uid, authorities):
    author = accounts.get(row["user_id"], {})
    deleted = bool(row.get("deleted_at"))
    return dict(
        id=row["id"],
        authorName=author.get("name", "Citizen"),
        avatar=author.get("avatar"),
        authorHandle=author.get("handle"),
        isAuthority=row["user_id"] in authorities,
        mine=row["user_id"] == uid,
        deleted=deleted,
        parentId=row.get("parent_id"),
        timeAgo=api._stamp_iso(row["created_at"]),
        text="" if deleted else row["body"],
    )


class Message(BaseModel):
    text: str = Field(default="", max_length=1500)
    parentId: UUID | None = None
    image: str | None = None
    imageKey: str | None = Field(default=None, max_length=512)
    reason: str = Field(default="", max_length=300)


def notify(c, uid):
    try:
        db().table("notifications").insert(
            dict(
                user_id=uid,
                complaint_id=c["id"],
                type="comment",
                title=c["complaint_number"] + " · New comment",
                description="A new comment was posted on your complaint.",
            )
        ).execute()
    except Exception:  # noqa: BLE001
        logger.warning("Failed to insert comment notification for complaint %s", c.get("id"), exc_info=True)


@router.post("/reports/{rid}/comments")
def post_comment(rid: UUID, body: Message, tasks: BackgroundTasks, user=Depends(api._read_user)):
    text = body.text.strip()
    if not text:
        raise HTTPException(400, "Write a comment first.")
    c = report(rid, user, use_cache=True)
    uid = user["id"]
    values = dict(complaint_id=str(rid), user_id=uid, body=text)
    recipient = c["user_id"]
    if body.parentId:
        try:
            parents = (
                db()
                .table("complaint_comments")
                .select("user_id")
                .eq("id", str(body.parentId))
                .eq("complaint_id", str(rid))
                .is_("deleted_at", "null")
                .execute()
                .data
            )
        except APIError as exc:
            _schema_unavailable(exc, "Threaded replies")
        if not parents:
            raise HTTPException(409, "This comment is no longer available.")
        values["parent_id"] = str(body.parentId)
        recipient = parents[0]["user_id"]
    try:
        row = db().table("complaint_comments").insert(values).execute().data[0]
    except APIError as exc:
        _schema_unavailable(exc, "Comments")
    for target in {recipient, c["user_id"]} - {uid}:
        tasks.add_task(notify, c, target)
    return dict(id=row["id"], timeAgo=api._stamp_iso(row["created_at"]))


@router.post("/reports/{rid}/comments/{item}/delete")
def delete_comment(rid: UUID, item: UUID, body: Message, user=Depends(api._read_user)):
    report(rid, user, use_cache=True)
    fields = dict(deleted_at=now())
    if inbox(user["id"]):
        fields.update(deleted_by=user["id"], deletion_reason=body.reason.strip())
    rows = (
        db()
        .table("complaint_comments")
        .update(fields)
        .eq("id", str(item))
        .eq("user_id", user["id"])
        .eq("complaint_id", str(rid))
        .is_("deleted_at", "null")
        .execute()
        .data
    )
    if not rows:
        raise HTTPException(403, "Only the author can delete this comment.")
    return {"ok": True}


@router.get("/reports/{rid}/deleted-comments")
def history(rid: UUID, user=Depends(api.current)):
    if not user["staff"]:
        raise HTTPException(403, "Authority access required.")
    report(rid, user, use_cache=False)
    rows = (
        db()
        .table("complaint_comments")
        .select("*")
        .eq("complaint_id", str(rid))
        .not_.is_("deleted_at", "null")
        .order("created_at")
        .execute()
        .data
    )
    names = _account_names()
    return [
        dict(
            id=r["id"],
            sender_id=r["user_id"],
            sender_name=names.get(r["user_id"], "Account unavailable"),
            body=r["body"],
            created_at=r["created_at"],
            deleted_at=r["deleted_at"],
            deleted_by=r.get("deleted_by") or r["user_id"],
            deleted_by_name=names.get(r.get("deleted_by") or r["user_id"], "Account unavailable"),
            reason=r.get("deletion_reason"),
        )
        for r in rows
    ]


def allowed(c, user):
    if not user["staff"]:
        return user["id"] == c["user_id"]
    if not api._authority_can_access(user, c):
        return False
    officer = c.get("assigned_officer_id")
    return not officer or user["id"] == officer


def active_thread(c, user):
    threads = c.get("complaint_chats") or []
    if not threads:
        return None
    officer = c.get("assigned_officer_id")
    if officer:
        return next((t for t in threads if t["officer_id"] == officer), None)
    if user["staff"]:
        return next((t for t in threads if t["officer_id"] == user["id"]), None)
    return max(threads, key=lambda t: t.get("updated_at") or "")


def thread(rid, user, start=False):
    c = report(rid, user, use_cache=False)
    if not allowed(c, user):
        raise HTTPException(403, "This conversation is private.")
    assigned = c.get("assigned_officer_id")

    def lookup():
        try:
            q = db().table("complaint_chats").select("*").eq("complaint_id", str(rid))
            if assigned:
                q = q.eq("officer_id", assigned)
            elif user["staff"]:
                q = q.eq("officer_id", user["id"])
            else:
                q = q.order("updated_at", desc=True).limit(1)
            return q.execute().data or []
        except APIError as exc:
            _schema_unavailable(exc, "Private chat")

    rows = lookup()
    if not rows and start and user["staff"]:
        officer = assigned or user["id"]
        try:
            db().table("complaint_chats").upsert(
                dict(complaint_id=str(rid), officer_id=officer),
                on_conflict="complaint_id,officer_id",
                ignore_duplicates=True,
            ).execute()
        except APIError as exc:
            _schema_unavailable(exc, "Private chat")
        rows = lookup()
    if not rows:
        raise HTTPException(403, "The assigned authority must contact the citizen first.")
    return c, rows[0]


@router.get("/reports/{rid}/chat")
def chat(rid: UUID, user=Depends(api.current)):
    _, t = thread(rid, user)
    try:
        rows = perf.rows(
            lambda: db()
            .table("chat_messages")
            .select("id,sender_id,body,created_at,deleted_at,deleted_by,deletion_reason,has_photo")
            .eq("chat_id", t["id"])
            .order("created_at")
            .order("id")
        )
    except APIError as exc:
        _schema_unavailable(exc, "Private chat")
    names = _account_names()
    for r in rows:
        r["sender_name"] = names.get(r["sender_id"], "Account unavailable")
        if r.get("deleted_by"):
            r["deleted_by_name"] = names.get(r["deleted_by"], "Account unavailable")
        if r.pop("has_photo"):
            # All private attachments go through the authorised endpoint, which
            # redirects S3 objects to a short-lived presigned GET URL and never
            # exposes an unrestricted CloudFront URL.
            r["photo"] = f"/api/reports/{rid}/chat-photo/{r['id']}"
        if r["deleted_at"] and not user["staff"]:
            r.update(body="", photo=None, deletion_reason=None)
    return dict(messages=rows, closed=bool(t["closed_at"]))


@router.get("/reports/{rid}/chat-photo/{item}")
def attachment(rid: UUID, item: UUID, response: Response, user=Depends(api.current)):
    _, t = thread(rid, user)
    try:
        q = db().table("chat_messages").select("photo").eq("chat_id", t["id"]).eq("id", str(item))
        if not user["staff"]:
            q = q.is_("deleted_at", "null")
        rows = q.execute().data
    except APIError as exc:
        _schema_unavailable(exc, "Private chat")
    if not rows or not rows[0]["photo"]:
        raise HTTPException(404, "Photo unavailable.")
    raw = rows[0]["photo"]
    if not raw.startswith("s3:"):
        raise HTTPException(410, "Legacy attachment format is no longer supported.")
    if not s3.is_s3_ready():
        raise HTTPException(503, "Amazon S3 is not configured.")
    try:
        key = s3.validate_object_key(raw[3:])
        if not key.startswith(f"chat-attachments/{rid}/"):
            raise ValueError
    except ValueError as exc:
        raise HTTPException(404, "Photo unavailable.") from exc
    redirect = RedirectResponse(s3.get_private_url(key), status_code=307,
                                headers={"Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer"})
    # A redirect bypasses FastAPI's normal merging of refreshed session cookies.
    for cookie in response.headers.getlist("set-cookie"):
        redirect.headers.append("set-cookie", cookie)
    return redirect


@router.post("/reports/{rid}/chat/{action}")
def send(rid: UUID, action: str, body: Message, user=Depends(api.current)):
    if action == "send" and not (body.text.strip() or body.image or body.imageKey):
        raise HTTPException(400, "Please enter a message or photo.")
    c, t = thread(rid, user, action == "send")
    photo: str | None = None
    if action == "send":
        if body.imageKey:
            if not s3.is_s3_ready():
                raise HTTPException(503, "Amazon S3 is not configured.")
            try:
                key = s3.validate_object_key(body.imageKey)
                if not key.startswith(f"chat-attachments/{rid}/"):
                    raise ValueError("Invalid chat attachment scope.")
                s3.verify_uploaded_object(key)
            except ValueError as exc:
                raise HTTPException(400, str(exc)) from exc
            photo = "s3:" + key
        elif body.image:
            if not s3.is_s3_ready():
                raise HTTPException(503, "Amazon S3 is not configured.")
            blob = api._photo_bytes(body.image)
            key = s3.make_object_key("chat", str(rid), "image/jpeg")
            s3.upload_bytes(key, blob, "image/jpeg", cache_control=s3.PRIVATE_CACHE_CONTROL)
            photo = "s3:" + key
    uid = user["id"]
    try:
        if action == "read":
            db().table("chat_messages").update(dict(read_at=now()), returning="minimal").eq(
                "chat_id", t["id"]
            ).eq("recipient_id", uid).is_("read_at", "null").execute()
        elif action == "close" and user["staff"]:
            db().table("complaint_chats").update(dict(closed_at=now())).eq("id", t["id"]).execute()
        elif action == "send" and not t["closed_at"]:
            db().table("chat_messages").insert(
                dict(
                    chat_id=t["id"],
                    sender_id=uid,
                    recipient_id=c["user_id"] if user["staff"] else t["officer_id"],
                    body=body.text.strip(),
                    photo=photo,
                ),
                returning="minimal",
            ).execute()
        elif action == "delete" and body.parentId:
            rows = (
                db()
                .table("chat_messages")
                .update(dict(deleted_at=now(), deleted_by=uid, deletion_reason=body.reason.strip()))
                .eq("chat_id", t["id"])
                .eq("id", str(body.parentId))
                .eq("sender_id", uid)
                .is_("deleted_at", "null")
                .execute()
                .data
            )
            if not rows:
                raise HTTPException(403, "Only your own messages can be deleted.")
        else:
            raise HTTPException(409, "This action is unavailable.")
    except APIError as exc:
        _schema_unavailable(exc, "Private chat")
    return {"ok": True}
