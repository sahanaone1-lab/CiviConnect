"""CivicConnect FastAPI routes backed directly by Supabase Auth, PostgreSQL & Storage.

Preserves 100% of the existing /api/* contract used by the frontend (including
synthetic 0000 Aadhaar ID / username login, recovery codes, Citizen & Authority
dashboards, image streaming, comments, reactions, and timelines) with NO local
SQLite database.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import io
import os
import re
import secrets
import time
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Literal

from supabase_auth.errors import AuthRetryableError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

from . import workflow as wf, performance as perf
from .core.supabase_client import (
    SupabaseNotConfiguredError,
    get_config,
    get_supabase_admin_client,
    get_supabase_client,
    auth_client,
    get_supabase_user_client,
)
from .services import supabase_service as sb

root = Path(__file__).resolve().parents[1]
data = Path(os.getenv("CIVIC_DATA", root / "data"))
router = APIRouter(prefix="/api")

departments = {
    "Roads & Potholes": "Roads",
    "Garbage & Sanitation": "Sanitation",
    "Water Leakage": "Water supply",
    "Streetlights": "Electrical",
    "Drainage & Waterlogging": "Drainage",
    "Footpaths & Parks": "Public works",
    "Other": "Civic services",
}

DEPT_TO_CODE = {
    wf.ROADS: "ROADS",
    wf.WATER: "WATER",
    wf.DRAIN: "DRAIN",
    wf.WASTE: "WASTE",
    wf.LIGHT: "LIGHT",
    wf.PUBLIC: "PUBLIC",
}

DB_TO_UI_CATEGORY = {
    "Road pothole": "Roads & Potholes",
    "Road damage": "Roads & Potholes",
    "Drainage overflow": "Drainage & Waterlogging",
    "Water leakage": "Water Leakage",
    "Garbage overflow": "Garbage & Sanitation",
    "Streetlight failure": "Streetlights",
    "Footpath damage": "Footpaths & Parks",
    "Other civic issues": "Other",
}

DB_TO_UI_STATUS = {
    "Submitted": "reported",
    "Viewed": "verified",
    "In Progress": "in_progress",
    "Awaiting Citizen Confirmation": "awaiting",
    "Confirmed Resolved": "resolved",
    "Reopened": "reopened",
}

UI_TO_DB_STATUS = {
    "reported": "Submitted",
    "classified": "Submitted",
    "forwarded": "Submitted",
    "verified": "Viewed",
    "in_progress": "In Progress",
    "awaiting": "Awaiting Citizen Confirmation",
    "resolved": "Confirmed Resolved",
    "reopened": "Reopened",
}

EVENT_LABELS = {
    "submitted": "Submitted",
    "classified": "AI classification completed",
    "forwarded": "Forwarded to department",
    "viewed": "Viewed by authority",
    "in_progress": "In progress",
    "awaiting": "Awaiting citizen confirmation",
    "resolved": "Confirmed resolved",
    "assigned": "Reassigned",
    "priority": "Priority changed",
    "remark": "Authority remark",
    "reopened": "Resolution rejected · Complaint reopened",
    "completed": "Work completed",
    "photo": "Resolution photograph uploaded",
    "feedback": "Citizen feedback",
}

TARGETS = {
    p: int(os.getenv("CIVIC_TARGET_" + p.upper(), h))
    for p, h in (("critical", 24), ("high", 72), ("low", 168))
}

ACCESS_COOKIE = "civic_at"
REFRESH_COOKIE = "civic_rt"
IST = timezone(timedelta(hours=5, minutes=30))


def _secret() -> bytes:
    return os.getenv(
        "IDENTITY_HASH_SECRET",
        os.getenv("SECRET_KEY", "civic-dev-only-secret"),
    ).encode("utf-8")


def token(value: str) -> str:
    return hmac.new(_secret(), value.encode("utf-8"), hashlib.sha256).hexdigest()


def identity(value: str) -> str:
    if not re.fullmatch(r"0000 ?[0-9]{4} ?[0-9]{4}", value.strip()):
        raise HTTPException(400, "Use a synthetic 12-digit ID beginning with 0000.")
    return sb.hash_fictional_identity(value)


def _set_auth_cookies(
    response: Response,
    access_token: str,
    refresh_token: str,
    remember: bool = False,
) -> None:
    secure = os.getenv("CIVIC_HTTPS") == "1"
    max_age = 2592000 if remember else None
    response.set_cookie(
        ACCESS_COOKIE,
        access_token,
        max_age=max_age,
        httponly=True,
        samesite="lax",
        secure=secure,
    )
    response.set_cookie(
        REFRESH_COOKIE,
        refresh_token,
        max_age=max_age,
        httponly=True,
        samesite="lax",
        secure=secure,
    )


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie(ACCESS_COOKIE)
    response.delete_cookie(REFRESH_COOKIE)


def _parse_iso(ts: str | None) -> int:
    if not ts:
        return int(time.time())
    try:
        return int(datetime.fromisoformat(ts.replace("Z", "+00:00")).timestamp())
    except ValueError:
        return int(time.time())


def _stamp_iso(ts: str | None) -> str:
    epoch = _parse_iso(ts)
    return datetime.fromtimestamp(epoch, IST).strftime("%d %b %Y, %H:%M IST")


def _ago(timestamp: int) -> str:
    seconds = max(0, int(time.time()) - timestamp)
    for unit, label in [(86400, "d"), (3600, "h"), (60, "m")]:
        if seconds >= unit:
            return f"{seconds // unit}{label} ago"
    return "Just now"


def _photo_bytes(value: str) -> bytes:
    try:
        raw = base64.b64decode(value.split(",", 1)[1], validate=True)
        if len(raw) > 5242880:
            raise ValueError()
        with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as im:
            if im.width * im.height > 20000000:
                raise ValueError()
            im.thumbnail((1920, 1920))
            out = io.BytesIO()
            ImageOps.exif_transpose(im).convert("RGB").save(out, "JPEG", quality=88)
            return out.getvalue()
    except (ValueError, IndexError, OSError, Image.DecompressionBombError, SyntaxError):
        raise HTTPException(400, "Choose a valid JPG, PNG or WebP up to 5 MB and 20 megapixels.")


def _resolve_session(request: Request, response: Response | None = None) -> dict[str, Any]:
    """Validate Supabase JWT from HttpOnly cookie; auto-refresh if expired."""
    access_token = request.cookies.get(ACCESS_COOKIE, "").strip()
    refresh_token = request.cookies.get(REFRESH_COOKIE, "").strip()
    if not access_token and not refresh_token:
        raise HTTPException(401, "Please sign in again.")

    try:
        anon = get_supabase_client()
    except SupabaseNotConfiguredError as exc:
        raise HTTPException(503, str(exc)) from exc

    user_id: str | None = None
    if access_token:
        try:
            user_res = anon.auth.get_user(access_token)
            if user_res and user_res.user:
                user_id = user_res.user.id
        except AuthRetryableError as exc:
            raise HTTPException(503, "Sign-in service unavailable.") from exc
        except Exception:  # noqa: BLE001 - attempt refresh token below
            user_id = None

    if not user_id and refresh_token:
        try:
            refreshed = auth_client().auth.refresh_session(refresh_token)
            if refreshed and refreshed.session and refreshed.user:
                access_token = refreshed.session.access_token
                refresh_token = refreshed.session.refresh_token
                user_id = refreshed.user.id
                if response is not None:
                    _set_auth_cookies(response, access_token, refresh_token, remember=False)
        except AuthRetryableError as exc:
            raise HTTPException(503, "Sign-in service unavailable.") from exc
        except Exception:  # noqa: BLE001
            user_id = None

    if not user_id:
        raise HTTPException(401, "Please sign in again.")

    user_client = get_supabase_user_client(access_token)
    profile_res = (
        user_client.table("users")
        .select("id,role,department_id,ward_id,full_name,locality,is_active,deleted_at,is_supervisor")
        .eq("id", user_id)
        .maybe_single()
        .execute()
    )
    profile = profile_res.data if profile_res else None
    if not profile or not profile.get("is_active", True) or profile.get("deleted_at"):
        raise HTTPException(401, "Account profile not found or inactive.")

    verified = {
        "id": user_id,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "profile": profile,
        "role": profile["role"],
        "staff": profile["role"] in ("authority", "admin"),
        "admin": profile["role"] == "admin",
        "supervisor": bool(profile.get("is_supervisor")) or profile["role"] == "admin",
    }

    perf.sessions.put(
        token(access_token), {k: verified[k] for k in ("id", "staff", "admin", "supervisor", "profile")}
    )
    return verified


def current(request: Request, response: Response) -> dict[str, Any]:
    return _resolve_session(request, response)


def _rank(
    priority: str,
    category: str,
    title: str,
    description: str,
    locality: str,
    created_ms: int,
    affected_count: int,
) -> dict[str, Any]:
    level = (
        priority
        if priority in ("critical", "high", "low")
        else ("low" if category in ("Footpaths & Parks", "Other") else "high")
    )
    age = max(0, int(time.time() - created_ms / 1000) // 3600)
    words = f"{title} {description} {locality}".lower()
    risk = bool(
        re.search(
            r"open manhole|overflow|danger|injur|accident|deep pothole|exposed|traffic signal|burst",
            words,
        )
    )
    facility = bool(
        re.search(
            r"school|hospital|clinic|station|campus|market|bus (stop|depot|shelter)",
            words,
        )
    )
    sev_score = {"critical": 40, "high": 25, "low": 5}[level]
    factors = {
        "Severity": sev_score,
        "Safety keywords": 30 * int(risk),
        "Public facility mentioned": 15 * int(facility),
        "Affected residents": min(30, affected_count),
        "Age (days)": min(14, age // 24),
    }
    return {
        "band": level,
        "score": sum(factors.values()),
        "factors": factors,
        "target": TARGETS[level],
        "hours": age,
    }


def _authority_can_access(user: dict[str, Any], complaint: dict[str, Any]) -> bool:
    if user["admin"] or user["supervisor"]:
        return True
    if not user["staff"]:
        return False
    profile = user["profile"]
    return bool(
        (profile.get("department_id") and complaint.get("department_id") == profile.get("department_id"))
        or (profile.get("ward_id") and complaint.get("ward_id") == profile.get("ward_id"))
    )


def _upload_storage(
    bucket: str, storage_path: str, payload: bytes, content_type: str = "image/jpeg"
) -> str:
    admin = get_supabase_admin_client()
    admin.storage.from_(bucket).upload(
        storage_path,
        payload,
        file_options={"content-type": content_type, "upsert": "false"},
    )
    return storage_path


class Credentials(BaseModel):
    username: str = Field(max_length=120)
    password: str = Field(max_length=128)
    remember: bool = False


class Registration(Credentials):
    name: str = Field(max_length=80)
    aadhaar: str = Field(max_length=14)
    confirm: str


@router.post("/register")
def register(body: Registration):
    handle = body.username.strip().lower()
    if not body.name.strip() or not re.fullmatch(r"[a-z][a-z0-9_]{2,23}", handle):
        raise HTTPException(
            400,
            "Enter your name and a username of 3–24 letters, digits or underscores, starting with a letter.",
        )
    if body.confirm != body.password:
        raise HTTPException(400, "Passwords must match.")
    if not 12 <= len(body.password) <= 128 or not body.password.strip():
        raise HTTPException(400, "Choose a password of 12–128 characters.")

    id_hash = identity(body.aadhaar)
    recovery = secrets.token_urlsafe(20)
    synthetic_email = f"{handle}@civicconnect.example"

    try:
        admin = get_supabase_admin_client()
    except SupabaseNotConfiguredError as exc:
        raise HTTPException(503, str(exc)) from exc

    # Check duplicate username or hashed test ID
    dup_user = admin.table("users").select("id").eq("username", handle).maybe_single().execute()
    if dup_user and dup_user.data:
        raise HTTPException(409, "Username already registered.")
    dup_id = admin.table("users").select("id").eq("identity_ref_hash", id_hash).maybe_single().execute()
    if dup_id and dup_id.data:
        raise HTTPException(409, "Test ID already registered.")

    try:
        auth_res = admin.auth.admin.create_user(
            {
                "email": synthetic_email,
                "password": body.password,
                "email_confirm": True,
                "user_metadata": {
                    "full_name": body.name.strip(),
                    "username": handle,
                },
                "app_metadata": {
                    "recovery_hash": token(recovery),
                },
            }
        )
        user_id = auth_res.user.id
        admin.table("users").upsert(
            {
                "id": user_id,
                "full_name": body.name.strip(),
                "username": handle,
                "email": synthetic_email,
                "role": "citizen",
                "department_id": None,
                "is_supervisor": False,
                "is_active": True,
                "is_demo": False,
                "identity_ref_hash": id_hash,
            },
            on_conflict="id",
        ).execute()
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(409, f"Could not register account: {exc}") from exc

    perf.profiles.clear()
    return {"recovery": recovery}


class Reset(Credentials):
    code: str = Field(max_length=120)


@router.post("/reset")
def reset(body: Reset):
    handle = body.username.strip().lower()
    if not 12 <= len(body.password) <= 128 or not body.password.strip():
        raise HTTPException(400, "Choose a password of 12–128 characters.")
    try:
        admin = get_supabase_admin_client()
    except SupabaseNotConfiguredError as exc:
        raise HTTPException(503, str(exc)) from exc

    user_row = admin.table("users").select("id").eq("username", handle).maybe_single().execute()
    if not user_row or not user_row.data:
        raise HTTPException(400, "Invalid username or recovery code.")

    uid = user_row.data["id"]
    auth_user = admin.auth.admin.get_user_by_id(uid)
    stored_hash = (auth_user.user.app_metadata or {}).get("recovery_hash", "")
    if not stored_hash or not hmac.compare_digest(stored_hash, token(body.code.strip())):
        raise HTTPException(400, "Invalid username or recovery code.")

    new_recovery = secrets.token_urlsafe(20)
    admin.auth.admin.update_user_by_id(
        uid,
        {
            "password": body.password,
            "app_metadata": {
                **(auth_user.user.app_metadata or {}),
                "recovery_hash": token(new_recovery),
            },
        },
    )
    return {"recovery": new_recovery}


@router.post("/login")
def login(body: Credentials, response: Response):
    identifier = body.username.strip().lower()
    try:
        admin = get_supabase_admin_client()
    except SupabaseNotConfiguredError as exc:
        raise HTTPException(503, str(exc)) from exc

    # Resolve email from Aadhaar test ID, email, or username
    user_row = None
    if identifier[:1].isdigit():
        id_hash = identity(identifier)
        res = (
            admin.table("users")
            .select("id,email,role,is_active,deleted_at")
            .eq("identity_ref_hash", id_hash)
            .maybe_single()
            .execute()
        )
        user_row = res.data if res else None
    elif "@" in identifier:
        res = (
            admin.table("users")
            .select("id,email,role,is_active,deleted_at")
            .eq("email", identifier)
            .maybe_single()
            .execute()
        )
        user_row = res.data if res else None
    else:
        res = (
            admin.table("users")
            .select("id,email,role,is_active,deleted_at")
            .eq("username", identifier)
            .maybe_single()
            .execute()
        )
        user_row = res.data if res else None

    if (
        not user_row
        or not user_row.get("email")
        or not user_row.get("is_active", True)
        or user_row.get("deleted_at")
    ):
        raise HTTPException(401, "Incorrect username, test ID or password.")

    try:
        session_res = auth_client().auth.sign_in_with_password(
            {"email": user_row["email"], "password": body.password}
        )
        if not session_res or not session_res.session:
            raise ValueError("No session returned.")
    except AuthRetryableError as exc:
        raise HTTPException(503, "Sign-in service unavailable. Please retry.") from exc
    except Exception:  # noqa: BLE001
        raise HTTPException(401, "Incorrect username, test ID or password.")

    _set_auth_cookies(
        response,
        session_res.session.access_token,
        session_res.session.refresh_token,
        remember=body.remember,
    )
    return {
        "ok": True,
        "authority": user_row["role"] in ("authority", "admin"),
    }


@router.post("/logout")
def logout(request: Request, response: Response):
    access_token = request.cookies.get(ACCESS_COOKIE, "").strip()
    if access_token:
        try:
            get_supabase_user_client(access_token).auth.sign_out()
        except Exception:  # noqa: BLE001
            pass
    perf.sessions.clear()
    _clear_auth_cookies(response)
    return {"ok": True}


def _media_scope(user):
    p = user["profile"]
    return (user["id"], user["staff"], user["supervisor"], p.get("department_id"), p.get("ward_id"))


def _read_user(request: Request, response: Response):
    key = token(request.cookies.get(ACCESS_COOKIE, ""))
    return perf.sessions.get(key) or current(request, response)


@router.get("/image/{kind}/{item}")
def image(
    kind: Literal["avatar", "photo", "completion"],
    item: str,
    response: Response,
    width: int = 0,
    user=Depends(_read_user),
):
    if width not in (0, 128, 480, 960):
        raise HTTPException(400, "Unsupported image width.")
    cfg = get_config()
    key = (_media_scope(user), kind, item)
    path = perf.paths.get(key)
    if not path:
        admin = get_supabase_admin_client()
        if kind == "avatar":
            res = (
                admin.table("public_profiles")
                .select("profile_image")
                .eq("id", item)
                .maybe_single()
                .execute()
            )
            path = res.data["profile_image"] if res and res.data else None
        else:
            # A cache miss (deep link, restart or expiry) must recheck visibility.
            for table, column in [
                ("complaint_images", "storage_path"),
                ("complaint_updates", "image_path"),
                ("complaints", "image_url" if kind == "photo" else "resolution_image_url"),
            ]:
                if kind == "photo" and table == "complaint_updates":
                    continue
                if table == "complaints":
                    q = perf.scoped(admin.table(table).select(column), user)
                else:
                    q = admin.table(table).select(
                        column + ",complaints!inner(user_id,is_public,department_id,ward_id,deleted_at)"
                    )
                    if table == "complaint_images":
                        q = q.eq("image_kind", "evidence" if kind == "photo" else "resolution")
                res = q.eq("id", item).maybe_single().execute()
                if not res or not res.data:
                    continue
                c = res.data.get("complaints")
                if c and (c["deleted_at"] or not _visible(user, c)):
                    raise HTTPException(404)
                path = res.data[column]
                break
        if not path:
            raise HTTPException(404, "Photo not found.")
        perf.paths.put(key, path)
    bucket = cfg.resolution_bucket if kind == "completion" else cfg.complaint_bucket
    blob = perf.media(bucket, path, width)
    mime = (
        "image/webp"
        if width or blob[8:12] == b"WEBP"
        else ("image/png" if blob.startswith(b"\x89PNG") else "image/jpeg")
    )
    response.headers["Cache-Control"] = "private, max-age=300"
    response.headers["Vary"] = "Cookie"
    response.headers["Content-Type"] = mime
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.status_code = 200
    response.body = blob
    response.headers["Content-Length"] = str(len(blob))
    return response


class Profile(BaseModel):
    bio: str = Field(max_length=240)
    locality: str = Field(max_length=100)
    avatar: str | None = None


@router.post("/profile")
def profile(body: Profile, user=Depends(current)):
    cfg = get_config()
    updates: dict[str, Any] = {
        "locality": body.locality.strip(),
        "bio": body.bio.strip(),
    }
    if body.avatar:
        payload = _photo_bytes(body.avatar)
        avatar_path = _upload_storage(
            cfg.complaint_bucket,
            f"complaints/avatars/{uuid.uuid4()}.jpg",
            payload,
        )
        updates["profile_image"] = avatar_path

    sb_user = get_supabase_user_client(user["access_token"])
    sb_user.table("users").update(updates).eq("id", user["id"]).execute()
    perf.paths.clear()
    perf.profiles.clear()
    return {"ok": True}


class Report(BaseModel):
    title: str = Field(max_length=150)
    description: str = Field(max_length=3000)
    locality: str = Field(max_length=150)
    category: str
    images: list[str] = Field(min_length=1, max_length=4)


@router.post("/reports")
def report(body: Report, user=Depends(current)):
    if (
        len(body.title.strip()) < 5
        or len(body.description.strip()) < 15
        or len(body.locality.strip()) < 3
        or body.category not in departments
    ):
        raise HTTPException(400, "Check the title, description, location and category.")

    cfg = get_config()
    processed_images = [_photo_bytes(val) for val in body.images]
    uploaded_paths = [
        _upload_storage(cfg.complaint_bucket, f"complaints/{uuid.uuid4()}.jpg", blob)
        for blob in processed_images
    ]

    db_category = sb.UI_TO_DB_CATEGORY.get(body.category, "Other civic issues")
    sb_user = get_supabase_user_client(user["access_token"])
    try:
        inserted = (
            sb_user.table("complaints")
            .insert(
                {
                    "user_id": user["id"],
                    "ward_id": user["profile"].get("ward_id"),
                    "title": body.title.strip(),
                    "description": body.description.strip(),
                    "category": db_category,
                    "image_url": uploaded_paths[0],
                    "locality_text": body.locality.strip(),
                    "priority": "low",
                    "status": "Submitted",
                    "is_public": True,
                }
            )
            .execute()
        )
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            502, "Could not save your complaint. Check your reports before retrying."
        ) from exc

    complaint = inserted.data[0]
    cid = complaint["id"]

    # Insert all uploaded image records
    sb_user.table("complaint_images").insert(
        [
            {
                "complaint_id": cid,
                "storage_path": path,
                "alt_text": body.title.strip(),
                "image_kind": "evidence",
                "uploaded_by": user["id"],
            }
            for path in uploaded_paths
        ]
    ).execute()

    # Server-side rule-based triage & department assignment (privileged backend op)
    admin = get_supabase_admin_client()
    detection, score, dept_name, raw_sev, reason = wf.prediction(body.category, body.title)
    severity = (
        raw_sev
        if raw_sev in ("critical", "high", "low")
        else ("low" if body.category in ("Footpaths & Parks", "Other") else "high")
    )
    lower = body.title.lower()
    if ("pothole" in lower and any(w in lower for w in ("deep", "danger", "large"))) or any(
        w in lower for w in ("severe waterlogging", "major overflow", "burst main")
    ):
        severity = "critical"
        reason = "Reported severe damage presents an immediate public safety risk."

    dept_row = (
        admin.table("departments")
        .select("id")
        .eq("department_code", DEPT_TO_CODE[dept_name])
        .maybe_single()
        .execute()
    )
    dept_id = dept_row.data["id"] if dept_row and dept_row.data else None
    admin.table("complaints").update(
        {
            "department_id": dept_id,
            "priority": severity,
            "ai_classification": detection,
            "ai_confidence": float(score),
        }
    ).eq("id", cid).execute()

    admin.table("complaint_updates").insert(
        [
            {
                "complaint_id": cid,
                "actor_id": user["id"],
                "event_type": "submitted",
                "detail": body.title.strip(),
            },
            {
                "complaint_id": cid,
                "actor_id": user["id"],
                "event_type": "classified",
                "detail": f"Rule-based classification · {detection} · {reason}",
            },
            {
                "complaint_id": cid,
                "actor_id": user["id"],
                "event_type": "forwarded",
                "detail": f"{severity.title()} priority · {dept_name}",
            },
        ]
    ).execute()

    return {
        "ticketCode": complaint["complaint_number"],
        "demo": {
            "detection": detection,
            "officer": wf.OFFICERS.get(dept_name, "Department Officer"),
            "reason": reason,
            "severity": severity,
            "department": dept_name,
        },
    }


@router.post("/follow/{handle}")
def follow(handle: str, user=Depends(current)):
    admin = get_supabase_admin_client()
    target = admin.table("users").select("id").eq("username", handle).maybe_single().execute()
    if not target or not target.data or target.data["id"] == user["id"]:
        raise HTTPException(404, "User not found.")

    target_id = target.data["id"]
    sb_user = get_supabase_user_client(user["access_token"])
    existing = (
        sb_user.table("user_follows")
        .select("following_id")
        .eq("follower_id", user["id"])
        .eq("following_id", target_id)
        .maybe_single()
        .execute()
    )
    if existing and existing.data:
        sb_user.table("user_follows").delete().eq("follower_id", user["id"]).eq(
            "following_id", target_id
        ).execute()
    else:
        sb_user.table("user_follows").insert(
            {"follower_id": user["id"], "following_id": target_id}
        ).execute()
    perf.profiles.clear()
    return {"ok": True}


@router.post("/read")
def read(user=Depends(current)):
    sb_user = get_supabase_user_client(user["access_token"])
    sb_user.table("notifications").update({"is_read": True}).eq("user_id", user["id"]).execute()
    return {"ok": True}


@router.post("/read/{event}")
def read_one(event: str, user=Depends(current)):
    sb_user = get_supabase_user_client(user["access_token"])
    sb_user.table("notifications").update({"is_read": True}).eq("id", event).eq(
        "user_id", user["id"]
    ).execute()
    return {"ok": True}


class Action(BaseModel):
    images: list[str] = Field(default_factory=list, max_length=4)
    confirmed: bool = False
    department: str = Field(default="", max_length=100)
    officer: str | int | None = None
    kind: Literal[
        "affected",
        "bookmark",
        "follow",
        "share",
        "comment",
        "status",
        "remark",
        "assign",
        "priority",
        "confirm",
        "reopen",
        "feedback",
    ]
    text: str = Field(default="", max_length=1500)
    status: Literal["reported", "verified", "in_progress", "resolved", "awaiting"] = "reported"
    priority: Literal["low", "medium", "high", "critical"] = "medium"


@router.post("/reports/{rid}")
def action(rid: str, body: Action, user=Depends(current)):
    uid, kind = user["id"], body.kind
    if kind in ("status", "remark", "assign", "priority") and not user["staff"]:
        raise HTTPException(403, "Authority access required.")
    if body.images and (kind != "status" or body.status != "awaiting"):
        raise HTTPException(400, "Attach images only when resolving work.")

    admin = get_supabase_admin_client()
    cfg = get_config()
    comp_res = (
        admin.table("complaints")
        .select(
            "user_id,department_id,ward_id,assigned_officer_id,is_public,share_count,complaint_number,title,status,priority"
        )
        .eq("id", rid)
        .is_("deleted_at", "null")
        .maybe_single()
        .execute()
    )
    complaint = comp_res.data if comp_res else None
    if not complaint:
        raise HTTPException(404, "Complaint not found.")

    if not _visible(user, complaint):
        raise HTTPException(403, "This complaint is outside your department.")

    if kind == "affected" and user["staff"]:
        raise HTTPException(403, "Only citizens can register as affected.")

    text = body.text.strip()
    sb_user = get_supabase_user_client(user["access_token"])

    if kind == "share":
        admin.table("complaints").update({"share_count": int(complaint.get("share_count", 0)) + 1}).eq(
            "id", rid
        ).execute()
        return {"ok": True}

    if kind == "comment":
        if not text:
            raise HTTPException(400, "Write a comment first.")
        sb_user.table("complaint_comments").insert(
            {"complaint_id": rid, "user_id": uid, "body": text}
        ).execute()
        if complaint["user_id"] != uid:
            admin.table("notifications").insert(
                {
                    "user_id": complaint["user_id"],
                    "complaint_id": rid,
                    "type": "comment",
                    "title": f"{complaint['complaint_number']} · {complaint['title']}",
                    "description": f"{user['profile']['full_name']} · {text}",
                }
            ).execute()
        return {"ok": True}

    if kind in ("affected", "bookmark", "follow"):
        existing = (
            sb_user.table("complaint_reactions")
            .select("complaint_id")
            .eq("user_id", uid)
            .eq("complaint_id", rid)
            .eq("kind", kind)
            .maybe_single()
            .execute()
        )
        if existing and existing.data:
            sb_user.table("complaint_reactions").delete().eq("user_id", uid).eq("complaint_id", rid).eq(
                "kind", kind
            ).execute()
        else:
            sb_user.table("complaint_reactions").insert(
                {"user_id": uid, "complaint_id": rid, "kind": kind}
            ).execute()
            if kind == "affected" and complaint["user_id"] != uid:
                admin.table("notifications").insert(
                    {
                        "user_id": complaint["user_id"],
                        "complaint_id": rid,
                        "type": "affected",
                        "title": f"{complaint['complaint_number']} · {complaint['title']}",
                        "description": f"{user['profile']['full_name']} · also marked this issue as affected",
                    }
                ).execute()
        return {"ok": True}

    if kind in ("confirm", "reopen", "feedback"):
        if complaint["user_id"] != uid:
            raise HTTPException(403, "Only the reporting citizen may respond.")
        current_status = complaint["status"]
        if kind == "confirm" and current_status == "Awaiting Citizen Confirmation":
            stage, db_status = "resolved", "Confirmed Resolved"
            text = text or "Citizen confirmed resolution."
        elif (
            kind == "reopen"
            and current_status in ("Awaiting Citizen Confirmation", "Confirmed Resolved")
            and text
        ):
            stage, db_status = "reopened", "Reopened"
        elif (
            kind == "feedback"
            and current_status in ("Awaiting Citizen Confirmation", "Confirmed Resolved", "Reopened")
            and text
        ):
            stage, db_status = "feedback", None
        else:
            raise HTTPException(409, "Check the current status and provide a reason or feedback.")

        if db_status:
            sb_user.table("complaints").update({"status": db_status}).eq("id", rid).execute()
        admin.table("complaint_updates").insert(
            {"complaint_id": rid, "actor_id": uid, "event_type": stage, "detail": text}
        ).execute()
        if stage == "reopened":
            staff = (
                admin.table("users")
                .select("id,department_id,ward_id,is_supervisor,role")
                .in_("role", ["authority", "admin"])
                .eq("is_active", True)
                .is_("deleted_at", "null")
                .execute()
                .data
            )
            alerts = [
                dict(
                    user_id=p["id"],
                    complaint_id=rid,
                    type="status",
                    title=complaint["complaint_number"] + " · Reopened",
                    description=text,
                )
                for p in staff
                if _authority_can_access(
                    dict(profile=p, staff=True, admin=p["role"] == "admin", supervisor=p["is_supervisor"]),
                    complaint,
                )
            ]
            if alerts:
                admin.table("notifications").insert(alerts).execute()
        return {"ok": True}

    # Authority actions
    if kind == "remark":
        if not text:
            raise HTTPException(400, "Write a remark.")
        admin.table("complaint_updates").insert(
            {"complaint_id": rid, "actor_id": uid, "event_type": "remark", "detail": text}
        ).execute()
        return {"ok": True}

    if kind == "priority":
        if not user["supervisor"]:
            raise HTTPException(403, "Supervisor access required.")
        if not text:
            raise HTTPException(400, "Give a reason for the change.")
        new_p = body.priority if body.priority in ("critical", "high", "low") else "high"
        admin.table("complaints").update({"priority": new_p}).eq("id", rid).execute()
        admin.table("complaint_updates").insert(
            {
                "complaint_id": rid,
                "actor_id": uid,
                "event_type": "priority",
                "detail": f"{complaint['priority']} → {new_p} · {text}",
            }
        ).execute()
        return {"ok": True}

    if kind == "assign":
        if not user["supervisor"]:
            raise HTTPException(403, "Supervisor access required.")
        if not text:
            raise HTTPException(400, "Give a reason for the change.")
        dept_code = DEPT_TO_CODE.get(body.department)
        if not dept_code:
            raise HTTPException(400, "Unknown department.")
        dept_row = (
            admin.table("departments")
            .select("id")
            .eq("department_code", dept_code)
            .maybe_single()
            .execute()
        )
        patch: dict[str, Any] = {"department_id": dept_row.data["id"]}
        patch["assigned_officer_id"] = str(body.officer) if body.officer else None
        if body.officer:
            officer = (
                admin.table("users")
                .select("role,department_id,is_supervisor")
                .eq("id", str(body.officer))
                .eq("is_active", True)
                .is_("deleted_at", "null")
                .maybe_single()
                .execute()
            )
            if (
                not officer
                or officer.data["role"] == "citizen"
                or not (
                    officer.data["role"] == "admin"
                    or officer.data["is_supervisor"]
                    or officer.data["department_id"] == patch["department_id"]
                )
            ):
                raise HTTPException(400, "Choose an officer from this department.")
        admin.table("complaints").update(patch).eq("id", rid).execute()
        perf.paths.clear()
        admin.table("complaint_updates").insert(
            {
                "complaint_id": rid,
                "actor_id": uid,
                "event_type": "assigned",
                "detail": f"{body.department} · {text}",
            }
        ).execute()
        return {"ok": True}

    if kind == "status":
        valid = {
            "Submitted": "verified",
            "Reopened": "verified",
            "Viewed": "in_progress",
            "In Progress": "awaiting",
        }
        if valid.get(complaint["status"]) != body.status:
            raise HTTPException(409, "Refresh to check the current work stage.")
        db_next = UI_TO_DB_STATUS.get(body.status)
        if not db_next:
            raise HTTPException(400, "Invalid status.")
        if db_next == "Awaiting Citizen Confirmation":
            if not text or not body.images or not body.confirmed:
                raise HTTPException(400, "Confirm the resolution with remarks and a photograph.")
            uploaded_res_paths = []
            for img_val in body.images:
                blob = _photo_bytes(img_val)
                path = _upload_storage(cfg.resolution_bucket, f"resolutions/{rid}/{uuid.uuid4()}.jpg", blob)
                uploaded_res_paths.append(path)
                admin.table("complaint_images").insert(
                    {
                        "complaint_id": rid,
                        "storage_path": path,
                        "alt_text": "Resolution photograph",
                        "image_kind": "resolution",
                        "uploaded_by": uid,
                    }
                ).execute()
                admin.table("complaint_updates").insert(
                    {
                        "complaint_id": rid,
                        "actor_id": uid,
                        "event_type": "photo",
                        "detail": "Resolution photograph uploaded",
                        "image_path": path,
                    }
                ).execute()
            admin.table("complaints").update(
                {
                    "status": db_next,
                    "resolution_notes": text,
                    "resolution_image_url": uploaded_res_paths[-1],
                }
            ).eq("id", rid).execute()
            admin.table("complaint_updates").insert(
                {"complaint_id": rid, "actor_id": uid, "event_type": "completed", "detail": text}
            ).execute()
        else:
            admin.table("complaints").update({"status": db_next}).eq("id", rid).execute()
            event_type = "viewed" if db_next == "Viewed" else "in_progress"
            admin.table("complaint_updates").insert(
                {
                    "complaint_id": rid,
                    "actor_id": uid,
                    "event_type": event_type,
                    "detail": text or f"Status updated to {db_next}",
                }
            ).execute()
        admin.table("notifications").insert(
            {
                "type": "status",
                "user_id": complaint["user_id"],
                "complaint_id": rid,
                "title": f"{complaint['complaint_number']} · {complaint['title']}",
                "description": db_next + " · " + (text or "Work status updated"),
            }
        ).execute()
        return {"ok": True}

    raise HTTPException(400, "Unsupported action.")


def _visible(user, c):
    if user["staff"]:
        return _authority_can_access(user, c)
    return c.get("is_public") or c["user_id"] == user["id"]


@router.get("/authority/stats")
def stats(user=Depends(_read_user)):
    if not user["staff"]:
        raise HTTPException(403, "Authority access required.")

    def query():
        uid = user["id"]
        q = (
            get_supabase_admin_client()
            .table("complaints")
            .select(
                "id,assigned_officer_id,status,submitted_at,touch:complaint_updates(),complaint_updates(actor_id,event_type,created_at)"
            )
        )
        return (
            perf.scoped(q, user)
            .eq("touch.actor_id", uid)
            .or_(f"assigned_officer_id.eq.{uid},touch.not.is.null")
            .order("id")
        )

    return perf.statistics(perf.rows(query), user["id"])


@router.get("/state")
def state(
    request: Request,
    response: Response,
    offset: int = 0,
    limit: int = 24,
    focus: str = "",
    subset: Literal["active", "completed", "saved", "author", ""] = "",
    author: uuid.UUID | None = None,
):
    started = time.monotonic()
    try:
        user = (
            _read_user(request, response)
            if offset or focus or subset
            else _resolve_session(request, response)
        )
    except HTTPException as exc:
        if exc.status_code == 401:
            return None
        raise
    authenticated = time.monotonic()
    uid = user["id"]
    admin = get_supabase_admin_client()
    limit = min(60, max(1, limit))
    offset = max(0, offset)
    # One scoped embedding replaces independent scans of all four child tables.
    fields = """id,complaint_number,user_id,department_id,ward_id,assigned_officer_id,title,description,category,priority,status,affected_count,ai_classification,locality_text,resolution_notes,share_count,is_public,is_demo,submitted_at,image_url,resolution_image_url,
    complaint_images(id,storage_path,image_kind,alt_text,created_at),
    complaint_updates(id,event_type,actor_id,image_path,detail,created_at),
    complaint_comments(id,user_id,body,created_at),
    complaint_reactions(user_id,kind,created_at)"""
    if subset == "saved":
        fields += ",saved:complaint_reactions!inner()"

    def complaints():
        q = perf.scoped(admin.table("complaints").select(fields), user).is_(
            "complaint_comments.deleted_at", "null"
        )
        if subset in ("active", "completed"):
            closed = ["Awaiting Citizen Confirmation", "Confirmed Resolved"]
            q = q.in_("status", closed) if subset == "completed" else q.not_.in_("status", closed)
        elif subset == "author":
            q = q.eq("user_id", str(author or uid))
        elif subset == "saved":
            q = q.eq("saved.user_id", uid).eq("saved.kind", "bookmark")
        if user["staff"]:
            q = q.order("priority")
        q = q.order("submitted_at", desc=True).order("id")
        if focus:
            try:
                uuid.UUID(focus)
            except ValueError:
                return []
            return q.eq("id", focus).execute().data or []
        return q.range(offset, offset + limit).execute().data or []

    batch = perf.reads.submit(complaints)
    dept = perf.reads.submit(perf.reference, "departments", "id,department_name,contact_email")
    wards = perf.reads.submit(perf.reference, "wards", "id,city,ward_name,ward_number")
    people = perf.reads.submit(perf.public_profiles)
    follows = (
        perf.reads.submit(
            perf.rows,
            lambda: admin.table("user_follows")
            .select("following_id")
            .eq("follower_id", uid)
            .order("following_id"),
        )
        if not offset and not focus and not subset
        else None
    )
    alerts = (
        perf.reads.submit(
            perf.rows,
            lambda: admin.table("notifications")
            .select("id,type,title,description,created_at,complaint_id,is_read")
            .eq("user_id", uid)
            .order("created_at", desc=True)
            .order("id"),
        )
        if not offset and not focus and not subset
        else None
    )
    comp_rows = batch.result()
    more = len(comp_rows) > limit
    comp_rows = comp_rows[:limit]
    # The sidebar totals must cover the jurisdiction even when Home is paginated.
    workload = None
    if user["staff"] and more and not (offset or focus or subset):
        workload = perf.reads.submit(
            perf.rows,
            lambda: perf.scoped(
                admin.table("complaints").select("locality_text,ward_id,department_id,category"), user
            )
            .not_.in_("status", ["Awaiting Citizen Confirmation", "Confirmed Resolved"])
            .order("id"),
        )

    def children(relation):
        for c in comp_rows:
            for row in sorted(c[relation], key=lambda r: r["created_at"]):
                yield dict(row, complaint_id=c["id"])

    dept_rows = dept.result()
    dept_by_id = {r["id"]: r for r in dept_rows}
    ward_by_id = {r["id"]: r for r in wards.result()}
    profile_rows = people.result()
    if not any(p["id"] == uid for p in profile_rows):
        # A registration in another worker may postdate the cached directory.
        perf.profiles.clear()
        profile_rows = perf.public_profiles()
        if not any(p["id"] == uid for p in profile_rows):
            raise HTTPException(503, "Your profile is temporarily unavailable. Please retry.")
    accounts: dict[str, dict[str, Any]] = {}
    authority_ids: set[str] = set()
    for r in profile_rows:
        if r.get("profile_image"):
            perf.paths.put((_media_scope(user), "avatar", r["id"]), r["profile_image"])
        wid = r.get("ward_id")
        ward_obj = ward_by_id.get(wid) if wid else None
        if r["role"] in ("authority", "admin"):
            authority_ids.add(r["id"])
        accounts[r["id"]] = {
            "id": r["id"],
            "handle": r["username"],
            "city": ward_obj["city"] if ward_obj else "Chennai",
            "demo": bool(r.get("is_demo")),
            "followers": r["followers"][0]["count"],
            "following": r["following"][0]["count"],
            "reports": 0,
            "name": r["full_name"],
            "ward": str(ward_obj["ward_number"]) if ward_obj else "",
            "bio": r.get("bio") or "",
            "locality": r.get("locality") or "",
            "joinedLabel": f"Joined {(r.get('created_at') or '')[:10]}",
            "avatar": (
                f"/api/image/avatar/{r['id']}?width=128&v={token(r['profile_image'])[:12]}"
                if r.get("profile_image")
                else None
            ),
        }

    # Social data is optional. Preserve access to reports on partial failure.
    warnings = []
    deadline = time.monotonic() + 1

    def optional(task, name):
        if not task:
            return []
        try:
            return task.result(timeout=max(0, deadline - time.monotonic()))
        except Exception:
            warnings.append(name)
            return []

    following_handles = [
        accounts[row["following_id"]]["handle"]
        for row in optional(follows, "follows")
        if row["following_id"] in accounts
    ]
    issues: dict[str, dict[str, Any]] = {}
    for c in comp_rows:
        cid = c["id"]
        author_id = c["user_id"]
        if author_id in accounts:
            accounts[author_id]["reports"] += 1
        if not _visible(user, c):
            continue

        author = accounts.get(
            author_id,
            {"id": author_id, "name": "Citizen", "handle": "citizen", "avatar": None},
        )
        dept_obj = dept_by_id.get(c.get("department_id")) if c.get("department_id") else None
        dept_name = dept_obj["department_name"] if dept_obj else wf.PUBLIC
        ward_obj = ward_by_id.get(c.get("ward_id")) if c.get("ward_id") else None
        ui_cat = DB_TO_UI_CATEGORY.get(c["category"], "Other")
        ui_status = DB_TO_UI_STATUS.get(c["status"], "reported")
        created_epoch = _parse_iso(c.get("submitted_at"))
        created_ms = created_epoch * 1000
        locality = c.get("locality_text") or (ward_obj["ward_name"] if ward_obj else "")

        demo_meta = None
        if c.get("is_demo") and c.get("ai_classification"):
            demo_meta = {
                "detection": c["ai_classification"],
                "department": dept_name,
                "officer": wf.OFFICERS.get(dept_name, "Department Officer"),
                "severity": c["priority"],
                "reason": c.get("resolution_notes") or f"{ui_cat} reported by citizen.",
            }

        issue = {
            "id": cid,
            "demo": demo_meta,
            "originalPriority": c["priority"],
            "officer": c.get("assigned_officer_id"),
            "ticketCode": c["complaint_number"],
            "title": c["title"],
            "description": c["description"],
            "category": ui_cat,
            "department": dept_name,
            "priority": c["priority"],
            "status": ui_status,
            "authorName": author["name"],
            "authorHandle": author["handle"],
            "avatar": author["avatar"],
            "locality": locality,
            "ward": str(ward_obj["ward_number"]) if ward_obj else "",
            "createdAtMs": created_ms,
            "timeAgo": _ago(created_epoch),
            "isMine": author_id == uid,
            "images": [],
            "comments": [],
            "updates": [],
            "shareCount": int(c.get("share_count") or 0),
            "affectedCount": int(c.get("affected_count") or 0),
            "isAffectedByMe": False,
            "isBookmarked": False,
            "isFollowing": False,
        }
        if user["staff"]:
            issue["rank"] = _rank(
                c["priority"],
                ui_cat,
                c["title"],
                c["description"],
                locality,
                created_ms,
                issue["affectedCount"],
            )
        if not demo_meta and c.get("ai_classification"):
            issue["classification"] = {
                "detection": c["ai_classification"],
                "department": dept_name,
                "reason": f"Rule-based classification ({c['ai_classification']})",
            }
        issues[cid] = issue

    # Attach images
    img_rows = children("complaint_images")
    resolution_img_by_complaint: dict[str, str] = {}
    for img in img_rows:
        cid = img["complaint_id"]
        if cid not in issues:
            continue
        perf.paths.put(
            (_media_scope(user), "photo" if img["image_kind"] == "evidence" else "completion", img["id"]),
            img["storage_path"],
        )
        if img["image_kind"] == "evidence":
            url = f"/api/image/photo/{img['id']}"
            issues[cid]["images"].append({"url": url, "alt": img.get("alt_text") or issues[cid]["title"]})
            issues[cid].setdefault("imageUrl", url)
        else:
            resolution_img_by_complaint[cid] = f"/api/image/completion/{img['id']}"

    for c in comp_rows:
        cid = c["id"]
        if cid not in issues:
            continue
        if not issues[cid]["images"] and c.get("image_url"):
            perf.paths.put((_media_scope(user), "photo", cid), c["image_url"])
            url = f"/api/image/photo/{cid}"
            issues[cid].update(imageUrl=url, images=[dict(url=url, alt=c["title"])])
        if c.get("resolution_image_url") and cid not in resolution_img_by_complaint:
            perf.paths.put((_media_scope(user), "completion", cid), c["resolution_image_url"])
            resolution_img_by_complaint[cid] = f"/api/image/completion/{cid}"
    # Reactions
    rx_rows = children("complaint_reactions")
    affected_by_users: list[dict[str, Any]] = []
    for rx in rx_rows:
        cid = rx["complaint_id"]
        if cid not in issues:
            continue
        issue = issues[cid]
        if rx["user_id"] == uid:
            key = {"affected": "isAffectedByMe", "bookmark": "isBookmarked", "follow": "isFollowing"}.get(
                rx["kind"]
            )
            if key:
                issue[key] = True
        elif rx["kind"] == "affected" and issue["isMine"] and rx["user_id"] in accounts:
            affected_by_users.append(
                {
                    "userHandle": accounts[rx["user_id"]]["handle"],
                    "issueId": cid,
                    "issueTicketCode": issue["ticketCode"],
                    "issueTitle": issue["title"],
                    "markedAgo": _ago(_parse_iso(rx.get("created_at"))),
                }
            )

    # Comments
    comment_rows = children("complaint_comments")
    for cm in comment_rows:
        cid = cm["complaint_id"]
        if cid not in issues:
            continue
        acc = accounts.get(cm["user_id"], {"name": "Citizen", "handle": "citizen", "avatar": None})
        issues[cid]["comments"].append(
            {
                "id": cm["id"],
                "authorName": acc["name"],
                "isAuthority": cm["user_id"] in authority_ids,
                "authorHandle": acc["handle"],
                "avatar": acc["avatar"],
                "ward": "",
                "timeAgo": _ago(_parse_iso(cm.get("created_at"))),
                "text": cm["body"],
            }
        )

    # Timeline updates
    upd_rows = children("complaint_updates")
    for u in upd_rows:
        cid = u["complaint_id"]
        if cid not in issues:
            continue
        acc = accounts.get(u["actor_id"], {"name": "CivicConnect", "id": u["actor_id"]})
        ev = u["event_type"]
        completion_url = None
        if ev == "priority" and " → " in (u["detail"] or ""):
            original = u["detail"].split(" → ")[0]
            if original in TARGETS and not any(
                step["status"] == "priority" for step in issues[cid]["updates"]
            ):
                issues[cid]["originalPriority"] = original
        if ev == "photo" and u.get("image_path"):
            perf.paths.put((_media_scope(user), "completion", u["id"]), u["image_path"])
        if ev == "photo":
            completion_url = (
                f"/api/image/completion/{u['id']}"
                if u.get("image_path")
                else resolution_img_by_complaint.get(cid)
            )
        issues[cid]["updates"].append(
            {
                "id": u["id"],
                "label": EVENT_LABELS.get(ev, ev.replace("_", " ").title()),
                "actor": acc["name"],
                "actorId": u["actor_id"],
                "at": _parse_iso(u.get("created_at")) * 1000,
                "completion": completion_url,
                "detail": u.get("detail") or "",
                "department": issues[cid]["department"],
                "status": "reported" if ev == "submitted" else ev,
                "timestamp": _stamp_iso(u.get("created_at")),
            }
        )

    # Ensure every complaint has at least an initial Submitted timeline entry
    by_id = {c["id"]: c for c in comp_rows}
    for cid, issue in issues.items():
        if not any(u["status"] == "reported" for u in issue["updates"]):
            issue["updates"].insert(
                0,
                {
                    "id": "start",
                    "actor": issue["authorName"],
                    "actorId": by_id[cid]["user_id"],
                    "at": issue["createdAtMs"],
                    "label": "Submitted",
                    "detail": issue["title"],
                    "status": "reported",
                    "department": issue["department"],
                    "timestamp": datetime.fromtimestamp(issue["createdAtMs"] / 1000, IST).strftime(
                        "%d %b %Y, %H:%M IST"
                    ),
                },
            )

        if (
            issue["status"] in ("resolved", "awaiting")
            and not any(u["status"] == "completed" for u in issue["updates"])
            and by_id[cid]["resolution_notes"]
        ):
            issue["updates"].append(
                dict(
                    id="notes-" + cid,
                    status="remark",
                    label="Resolution remarks",
                    detail=by_id[cid]["resolution_notes"],
                    department=issue["department"],
                    timestamp="",
                )
            )
        if cid in resolution_img_by_complaint and not any(u.get("completion") for u in issue["updates"]):
            issue["updates"].append(
                dict(
                    id="resolution-" + cid,
                    status="photo",
                    label=EVENT_LABELS["photo"],
                    detail=by_id[cid]["resolution_notes"] or "",
                    completion=resolution_img_by_complaint[cid],
                    department=issue["department"],
                    timestamp="",
                )
            )
    # Notifications
    notif_rows = optional(alerts, "notifications")
    notifications = [
        {
            "id": n["id"],
            "type": n["type"],
            "title": n["title"],
            "description": n["description"],
            "timeAgo": _stamp_iso(n.get("created_at")),
            "issueId": n.get("complaint_id"),
            "unread": not bool(n.get("is_read")),
        }
        for n in notif_rows
    ]

    authority_payload = None
    if user["staff"]:
        prof = user["profile"]
        dept_obj = dept_by_id.get(prof.get("department_id")) if prof.get("department_id") else None
        all_dept_names = [d["department_name"] for d in dept_rows]
        authority_payload = {
            "department": (
                "*"
                if (user["admin"] or user["supervisor"])
                else (dept_obj["department_name"] if dept_obj else wf.PUBLIC)
            ),
            "jurisdiction": prof.get("locality") or "Chennai",
            "supervisor": 1 if user["supervisor"] else 0,
            "contact": (dept_obj or {}).get("contact_email") or "",
            "departments": (
                all_dept_names
                if (user["admin"] or user["supervisor"])
                else ([dept_obj["department_name"]] if dept_obj else [])
            ),
            "directory": (
                [
                    {
                        "id": p["id"],
                        "name": p["full_name"],
                        "department": dept_by_id.get(p.get("department_id"), {}).get(
                            "department_name", "*"
                        ),
                    }
                    for p in profile_rows
                    if p["role"] in ("authority", "admin")
                ]
                if user["supervisor"]
                else []
            ),
        }

        if workload:
            authority_payload["workload"] = [
                dict(
                    department=dept_by_id.get(r["department_id"], {}).get("department_name", wf.PUBLIC),
                    category=DB_TO_UI_CATEGORY.get(r["category"], "Other"),
                    locality=r["locality_text"] or ward_by_id.get(r["ward_id"], {}).get("ward_name", ""),
                )
                for r in optional(workload, "workload")
            ]
    response.headers["Server-Timing"] = (
        f"session;dur={(authenticated - started) * 1000:.1f}, "
        f"feed;dur={(time.monotonic() - authenticated) * 1000:.1f}"
    )
    return {
        "warnings": warnings,
        "hasMore": more,
        "me": accounts[uid],
        "staff": user["staff"],
        "authority": authority_payload,
        "accounts": (
            [a for a in accounts.values() if a["reports"]]
            if offset or subset or focus
            else list(accounts.values())
        ),
        "issues": list(issues.values()),
        "notifications": notifications,
        "affectedByUsers": affected_by_users,
        "followingHandles": following_handles,
    }
