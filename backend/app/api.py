"""CivicConnect FastAPI routes backed directly by Supabase Auth, PostgreSQL and S3 media.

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
import logging
import os
import re
import secrets
import time
import uuid
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Literal

from supabase_auth.errors import AuthRetryableError
from httpx import RequestError
from postgrest.exceptions import APIError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from PIL import Image, ImageOps
from pydantic import BaseModel, Field

from . import workflow as wf, performance as perf
from .core.config import identity_secret, secure_cookies
from .core.supabase_client import (
    SupabaseNotConfiguredError,
    get_supabase_admin_client,
    get_supabase_client,
    auth_client,
    get_supabase_user_client,
)
from .services import s3_storage as s3, supabase_service as sb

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


def token(value: str) -> str:
    return hmac.new(identity_secret().encode("utf-8"), value.encode("utf-8"), hashlib.sha256).hexdigest()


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
    secure = secure_cookies()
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
    for name in (ACCESS_COOKIE, REFRESH_COOKIE):
        response.delete_cookie(name, secure=secure_cookies(), httponly=True, samesite="lax")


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


_SESSION_COLUMNS = "id,role,department_id,ward_id,full_name,locality,is_active,deleted_at,is_supervisor"


def _session_scope(profile, access_token):
    scope = {
        "id": profile["id"],
        "profile": profile,
        "staff": profile["role"] in ("authority", "admin"),
        "admin": profile["role"] == "admin",
        "supervisor": bool(profile.get("is_supervisor")) or profile["role"] == "admin",
    }
    perf.sessions.put(token(access_token), scope)
    return scope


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

    profile_res = (
        get_supabase_admin_client()
        .table("users")
        .select(_SESSION_COLUMNS)
        .eq("id", user_id)
        .maybe_single()
        .execute()
    )
    profile = profile_res.data if profile_res else None
    if not profile or not profile.get("is_active", True) or profile.get("deleted_at"):
        raise HTTPException(401, "Account profile not found or inactive.")

    return {
        **_session_scope(profile, access_token),
        "access_token": access_token,
        "refresh_token": refresh_token,
        "role": profile["role"],
    }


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
        raise HTTPException(409, "Could not register account. Check your details and retry.") from exc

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


class Login(Credentials):
    includeState: bool = False


@router.post("/login")
def login(body: Login, response: Response):
    started = time.monotonic()
    identifier = body.username.strip().lower()
    try:
        admin = get_supabase_admin_client()
    except SupabaseNotConfiguredError as exc:
        raise HTTPException(503, str(exc)) from exc

    # Resolve email from Aadhaar test ID, email, or username
    if identifier[:1].isdigit():
        column, identifier = "identity_ref_hash", identity(identifier)
    elif "@" in identifier:
        column = "email"
    else:
        column = "username"
    res = (
        admin.table("users")
        .select(_SESSION_COLUMNS + ",email")
        .eq(column, identifier)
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
        if body.includeState and (not session_res.user or session_res.user.id != user_row["id"]):
            raise ValueError("No matching session returned.")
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
    result: dict[str, Any] = {
        "ok": True,
        "authority": user_row["role"] in ("authority", "admin"),
    }
    if body.includeState:
        # Supabase just verified this identity. Reuse its scoped profile only
        # within the normal read cache and never serialize the session itself.
        profile = {k: v for k, v in user_row.items() if k != "email"}
        scope = _session_scope(profile, session_res.session.access_token)
        try:
            result["state"] = _feed_state(scope, response, started)
        except (RequestError, APIError, HTTPException):
            # Keep login successful. The client can retry the normal state read.
            pass
    return result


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
    _ = (kind, item, response, width, user)
    raise HTTPException(
        410,
        "Legacy Supabase Storage image proxy has been removed. All images are served via Amazon S3 & CloudFront.",
    )


class MediaKey(BaseModel):
    objectKey: str = Field(max_length=512)
    thumbnailKey: str | None = Field(default=None, max_length=512)
    contentType: str = Field(default="image/jpeg", max_length=64)
    fileSize: int = Field(default=0, ge=0, le=s3.MAX_IMAGE_BYTES)
    etag: str | None = Field(default=None, max_length=128)
    alt: str = Field(default="", max_length=200)


class Profile(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    bio: str = Field(max_length=240)
    locality: str = Field(max_length=100)
    avatar: str | None = None
    avatarKey: str | None = Field(default=None, max_length=512)
    avatarThumbnailKey: str | None = Field(default=None, max_length=512)


@router.post("/profile")
def profile(body: Profile, user=Depends(current)):
    updates: dict[str, Any] = {
        "locality": body.locality.strip(),
        "bio": body.bio.strip(),
    }
    if body.name is not None:
        if not body.name.strip():
            raise HTTPException(400, "Enter your full name.")
        updates["full_name"] = body.name.strip()
    if body.avatarKey or body.avatar:
        if not s3.is_s3_ready():
            raise HTTPException(503, "Amazon S3 storage is not configured.")
    if body.avatarKey:
        try:
            key = s3.validate_object_key(body.avatarKey)
            if not key.startswith(f"profiles/{user['id']}/"):
                raise ValueError("Invalid avatar scope.")
            if body.avatarThumbnailKey and body.avatarThumbnailKey != s3.make_thumbnail_key(key):
                raise ValueError("The thumbnail does not match this profile photo.")
            meta = s3.verify_uploaded_object(key)
        except ValueError as exc:
            raise HTTPException(400, str(exc)) from exc
        updates.update(
            profile_image=key,
            profile_image_provider="s3",
            profile_image_key=key,
            profile_thumbnail_key=body.avatarThumbnailKey,
            profile_image_version=(meta.get("etag") or "")[:12] or uuid.uuid4().hex[:12],
        )
    elif body.avatar:
        payload = _photo_bytes(body.avatar)
        key = s3.make_object_key("profile", user["id"], "image/jpeg")
        try:
            uploaded = s3.upload_bytes(key, payload, "image/jpeg", cache_control=s3.PUBLIC_CACHE_CONTROL)
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(502, "Could not upload profile photo to Amazon S3.") from exc
        thumb_key: str | None = None
        try:
            thumb_key, _ = s3.ensure_thumbnail(key, raw_bytes=payload)
        except Exception:  # noqa: BLE001
            pass
        updates.update(
            profile_image=key,
            profile_image_provider="s3",
            profile_image_key=key,
            profile_thumbnail_key=thumb_key,
            profile_image_version=(uploaded.get("etag") or "")[:12] or uuid.uuid4().hex[:12],
        )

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
    images: list[str] = Field(default_factory=list, max_length=4)
    imageKeys: list[MediaKey] = Field(default_factory=list, max_length=4)


@router.post("/reports")
def report(body: Report, user=Depends(current)):
    if (
        len(body.title.strip()) < 5
        or len(body.description.strip()) < 15
        or len(body.locality.strip()) < 3
        or body.category not in departments
    ):
        raise HTTPException(400, "Check the title, description, location and category.")
    if not body.images and not body.imageKeys:
        raise HTTPException(400, "Upload at least one photograph of the issue.")
    if body.images and body.imageKeys:
        raise HTTPException(400, "Use one upload method for up to four photographs.")
    if len({item.objectKey for item in body.imageKeys}) != len(body.imageKeys):
        raise HTTPException(400, "Choose distinct photographs.")

    if not s3.is_s3_ready():
        raise HTTPException(503, "Amazon S3 storage is not configured.")
    media_records: list[dict[str, Any]] = []
    if body.imageKeys:
        for item in body.imageKeys:
            try:
                key = s3.validate_object_key(item.objectKey)
                if not key.startswith(f"complaints/{user['id']}/"):
                    raise ValueError("Invalid complaint photo scope.")
                if item.thumbnailKey and item.thumbnailKey != s3.make_thumbnail_key(key):
                    raise ValueError("The thumbnail does not match this photo.")
                meta = s3.verify_uploaded_object(key)
            except ValueError as exc:
                raise HTTPException(400, str(exc)) from exc
            media_records.append(
                {
                    "path": key,
                    "provider": "s3",
                    "s3_key": key,
                    "thumbnail_key": item.thumbnailKey,
                    "content_type": meta["content_type"],
                    "file_size": meta["file_size"],
                    "etag": meta["etag"],
                    "alt": item.alt or body.title.strip(),
                }
            )
    else:
        processed_images = [_photo_bytes(val) for val in body.images]
        for blob in processed_images:
            key = s3.make_object_key("complaint", user["id"], "image/jpeg")
            try:
                uploaded = s3.upload_bytes(key, blob, "image/jpeg", cache_control=s3.PUBLIC_CACHE_CONTROL)
            except Exception as exc:  # noqa: BLE001
                raise HTTPException(502, "Could not upload complaint photograph to Amazon S3.") from exc
            thumb_key = None
            try:
                thumb_key, _ = s3.ensure_thumbnail(key, raw_bytes=blob)
            except Exception:  # noqa: BLE001
                pass
            media_records.append(
                {
                    "path": key,
                    "provider": "s3",
                    "s3_key": key,
                    "thumbnail_key": thumb_key,
                    "content_type": "image/jpeg",
                    "file_size": len(blob),
                    "etag": uploaded["etag"],
                    "alt": body.title.strip(),
                }
            )

    uploaded_paths = [m["path"] for m in media_records]
    has_s3_cols = True
    db_category = sb.UI_TO_DB_CATEGORY.get(body.category, "Other civic issues")
    complaint_row: dict[str, Any] = {
        "user_id": user["id"],
        "ward_id": user["profile"].get("ward_id"),
        "title": body.title.strip(),
        "description": body.description.strip(),
        "category": db_category,
        "image_url": uploaded_paths[0],
        "image_storage_provider": "s3",
        "image_thumbnail_key": media_records[0].get("thumbnail_key"),
        "locality_text": body.locality.strip(),
        "priority": "low",
        "status": "Submitted",
        "is_public": True,
    }

    sb_user = get_supabase_user_client(user["access_token"])
    try:
        inserted = sb_user.table("complaints").insert(complaint_row).execute()
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            502, "Could not save your complaint. Check your reports before retrying."
        ) from exc

    complaint = inserted.data[0]
    cid = complaint["id"]

    # Insert all uploaded image records
    image_rows = []
    for m in media_records:
        row: dict[str, Any] = {
            "complaint_id": cid,
            "storage_path": m["path"],
            "alt_text": m["alt"],
            "image_kind": "evidence",
            "uploaded_by": user["id"],
        }
        if has_s3_cols and m["provider"] == "s3":
            row.update(
                storage_provider="s3",
                s3_key=m["s3_key"],
                thumbnail_key=m.get("thumbnail_key"),
                content_type=m.get("content_type"),
                file_size=m.get("file_size"),
                etag=m.get("etag"),
            )
        image_rows.append(row)
    sb_user.table("complaint_images").insert(image_rows).execute()
    if any(m["provider"] == "s3" for m in media_records):
        from . import media as media_mod
        for m in media_records:
            if m["provider"] == "s3":
                media_mod.record_media_asset(
                    object_key=m["s3_key"],
                    thumbnail_key=m.get("thumbnail_key"),
                    category="complaint",
                    content_type=m.get("content_type") or "image/jpeg",
                    file_size=m.get("file_size") or 0,
                    user_id=user["id"],
                    complaint_id=cid,
                    etag=m.get("etag"),
                )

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
    affected: bool | None = None
    images: list[str] = Field(default_factory=list, max_length=4)
    resolutionKeys: list[MediaKey] = Field(default_factory=list, max_length=4)
    confirmed: bool = False
    department: str = Field(default="", max_length=100)
    officer: str | int | None = None
    kind: Literal[
        "affected",
        "delete",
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


def _set_affected(admin, rid, complaint, user, desired):
    # The count trigger updates a protected complaint field. Run only this
    # scoped reaction write as the service, after the caller checks visibility.
    uid = user["id"]
    key = {"complaint_id": rid, "user_id": uid, "kind": "affected"}
    reactions = admin.table("complaint_reactions")
    if desired is None:  # Older clients send a toggle.
        desired = not reactions.select("user_id").match(key).execute().data
    if not desired:
        reactions.delete().match(key).execute()
    else:
        added = reactions.upsert(key, ignore_duplicates=True).execute().data
        if added and complaint["user_id"] != uid:
            try:
                admin.table("notifications").insert({
                    "user_id": complaint["user_id"],
                    "complaint_id": rid,
                    "type": "affected",
                    "title": f"{complaint['complaint_number']} · {complaint['title']}",
                    "description": f"{user['profile']['full_name']} · also marked this issue as affected",
                }).execute()
            except (APIError, RequestError):
                # The reaction already committed. A retry should not undo it.
                logging.getLogger(__name__).warning("Affected notification failed for %s", rid)
    return {"ok": True, "affected": desired}


@router.post("/reports/{rid}")
def action(rid: str, body: Action, user=Depends(current)):
    uid, kind = user["id"], body.kind
    if kind in ("status", "remark", "assign", "priority") and not user["staff"]:
        raise HTTPException(403, "Authority access required.")
    if (body.images or body.resolutionKeys) and (kind != "status" or body.status != "awaiting"):
        raise HTTPException(400, "Attach images only when resolving work.")

    admin = get_supabase_admin_client()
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

    if kind == "affected":
        if user["staff"] or user["role"] != "citizen":
            raise HTTPException(403, "Only citizens can register as affected.")
        return _set_affected(admin, rid, complaint, user, body.affected)

    if kind == "delete":
        if user["staff"] or complaint["user_id"] != uid:
            raise HTTPException(403, "Only the reporting citizen can delete this complaint.")
        if not body.confirmed:
            raise HTTPException(400, "Confirm deletion of this complaint.")
        # Preserve audit history and evidence. Check ownership again on the write.
        removed = (
            admin.table("complaints")
            .update({"deleted_at": datetime.now(timezone.utc).isoformat()})
            .eq("id", rid)
            .eq("user_id", uid)
            .is_("deleted_at", "null")
            .execute()
        )
        if not removed.data:
            raise HTTPException(404, "Complaint not found.")
        perf.complaint_meta.delete(rid)
        return {"ok": True}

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
                    "description": "A new comment was posted on your complaint.",
                }
            ).execute()
        return {"ok": True}

    if kind in ("bookmark", "follow"):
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

    def notify_reporter(description):
        admin.table("notifications").insert(
            {
                "type": "status",
                "user_id": complaint["user_id"],
                "complaint_id": rid,
                "title": f"{complaint['complaint_number']} · {complaint['title']}",
                "description": description,
            }
        ).execute()

    # Authority actions
    if kind == "remark":
        if not text:
            raise HTTPException(400, "Write a remark.")
        admin.table("complaint_updates").insert(
            {"complaint_id": rid, "actor_id": uid, "event_type": "remark", "detail": text}
        ).execute()
        notify_reporter("Authority remark · " + text)
        return {"ok": True}

    if kind == "priority":
        if not user["supervisor"]:
            raise HTTPException(403, "Supervisor access required.")
        if not text:
            raise HTTPException(400, "Give a reason for the change.")
        new_p = body.priority if body.priority in ("critical", "high", "low") else "high"
        admin.table("complaints").update({"priority": new_p}).eq("id", rid).execute()
        perf.complaint_meta.delete(str(rid))
        admin.table("complaint_updates").insert(
            {
                "complaint_id": rid,
                "actor_id": uid,
                "event_type": "priority",
                "detail": f"{complaint['priority']} → {new_p} · {text}",
            }
        ).execute()
        notify_reporter(f"Priority changed to {new_p} · {text}")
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
        perf.complaint_meta.delete(str(rid))
        perf.paths.clear()
        admin.table("complaint_updates").insert(
            {
                "complaint_id": rid,
                "actor_id": uid,
                "event_type": "assigned",
                "detail": f"{body.department} · {text}",
            }
        ).execute()
        notify_reporter(f"Assigned to {body.department} · {text}")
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
            if not text or not (body.images or body.resolutionKeys) or not body.confirmed:
                raise HTTPException(400, "Confirm the resolution with remarks and a photograph.")
            if not s3.is_s3_ready():
                raise HTTPException(503, "Amazon S3 storage is not configured.")
            uploaded_res_paths = []
            res_media: list[dict[str, Any]] = []
            has_s3_cols = True
            if body.resolutionKeys:
                for item in body.resolutionKeys:
                    try:
                        key = s3.validate_object_key(item.objectKey)
                        if not key.startswith(f"resolutions/{rid}/"):
                            raise ValueError("Invalid resolution photo scope.")
                        if item.thumbnailKey and item.thumbnailKey != s3.make_thumbnail_key(key):
                            raise ValueError("The thumbnail does not match this photo.")
                        meta = s3.verify_uploaded_object(key)
                    except ValueError as exc:
                        raise HTTPException(400, str(exc)) from exc
                    res_media.append(
                        {
                            "path": key,
                            "provider": "s3",
                            "s3_key": key,
                            "thumbnail_key": item.thumbnailKey,
                            "content_type": meta["content_type"],
                            "file_size": meta["file_size"],
                            "etag": meta["etag"],
                        }
                    )
            else:
                for img_val in body.images:
                    blob = _photo_bytes(img_val)
                    key = s3.make_object_key("resolution", str(rid), "image/jpeg")
                    try:
                        uploaded = s3.upload_bytes(key, blob, "image/jpeg", cache_control=s3.PUBLIC_CACHE_CONTROL)
                    except Exception as exc:  # noqa: BLE001
                        raise HTTPException(502, "Could not upload resolution photograph to Amazon S3.") from exc
                    thumb_key = None
                    try:
                        thumb_key, _ = s3.ensure_thumbnail(key, raw_bytes=blob)
                    except Exception:  # noqa: BLE001
                        pass
                    res_media.append(
                        {
                            "path": key,
                            "provider": "s3",
                            "s3_key": key,
                            "thumbnail_key": thumb_key,
                            "content_type": "image/jpeg",
                            "file_size": len(blob),
                            "etag": uploaded["etag"],
                        }
                    )

            for m in res_media:
                path = m["path"]
                uploaded_res_paths.append(path)
                img_row: dict[str, Any] = {
                    "complaint_id": rid,
                    "storage_path": path,
                    "alt_text": "Resolution photograph",
                    "image_kind": "resolution",
                    "uploaded_by": uid,
                }
                upd_row: dict[str, Any] = {
                    "complaint_id": rid,
                    "actor_id": uid,
                    "event_type": "photo",
                    "detail": "Resolution photograph uploaded",
                    "image_path": path,
                }
                if has_s3_cols and m["provider"] == "s3":
                    img_row.update(
                        storage_provider="s3",
                        s3_key=m["s3_key"],
                        thumbnail_key=m.get("thumbnail_key"),
                        content_type=m.get("content_type"),
                        file_size=m.get("file_size"),
                        etag=m.get("etag"),
                    )
                    upd_row.update(
                        image_provider="s3",
                        image_s3_key=m["s3_key"],
                        image_thumbnail_key=m.get("thumbnail_key"),
                    )
                admin.table("complaint_images").insert(img_row).execute()
                admin.table("complaint_updates").insert(upd_row).execute()
            comp_patch: dict[str, Any] = {
                "status": db_next,
                "resolution_notes": text,
                "resolution_image_url": uploaded_res_paths[-1],
            }
            if has_s3_cols and res_media[-1]["provider"] == "s3":
                comp_patch["resolution_image_provider"] = "s3"
                comp_patch["resolution_thumbnail_key"] = res_media[-1].get("thumbnail_key")
            admin.table("complaints").update(comp_patch).eq("id", rid).execute()
            admin.table("complaint_updates").insert(
                [
                    {"complaint_id": rid, "actor_id": uid, "event_type": "completed", "detail": text},
                    {"complaint_id": rid, "actor_id": uid, "event_type": "awaiting", "detail": ""},
                ]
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
        notify_reporter(db_next + " · " + (text or "Work status updated"))
        return {"ok": True}

    raise HTTPException(400, "Unsupported action.")


def _visible(user, c):
    if user["staff"]:
        return _authority_can_access(user, c)
    return c.get("is_public") or c["user_id"] == user["id"]


def _pictures(c, kind, user):
    """Resolve canonical S3 objects exclusively to CloudFront URLs (+ WebP thumbnails).

    Deduplicates strictly by canonical S3 object key and content ETag so a
    migrated complaint NEVER renders both a CloudFront URL and a legacy proxy URL,
    while preserving genuine multi-image complaints.
    """
    _ = user
    evidence = kind == "photo"
    images: dict[str, dict[str, Any]] = {}
    seen_etags: set[str] = set()
    for row in sorted(c.get("complaint_images") or [], key=lambda r: r.get("created_at") or ""):
        if row.get("image_kind") != ("evidence" if evidence else "resolution"):
            continue
        s3_key = row.get("s3_key")
        if not s3_key or row.get("storage_provider") != "s3":
            continue
        etag = (row.get("etag") or "").strip('"')
        if s3_key in images or (etag and etag in seen_etags):
            continue
        version = (etag or token(s3_key))[:12]
        thumb_key = row.get("thumbnail_key")
        images[s3_key] = dict(
            id=row["id"],
            key=s3_key,
            alt=row.get("alt_text") or "",
            created_at=row.get("created_at"),
            url=s3.get_public_url(s3_key, version=version),
            thumbnailUrl=s3.get_public_url(thumb_key, version=version) if thumb_key else None,
        )
        if etag:
            seen_etags.add(etag)
    return images


def _history(c, user, accounts, department):
    photos = _pictures(c, "completion", user)
    # Batch inserts can share the same database timestamp.
    order = [
        "submitted",
        "classified",
        "forwarded",
        "viewed",
        "in_progress",
        "completed",
        "photo",
        "awaiting",
        "resolved",
        "reopened",
    ]
    events = sorted(
        c["complaint_updates"],
        key=lambda e: (
            e["created_at"],
            order.index(e["event_type"]) if e["event_type"] in order else len(order),
        ),
    )
    # The old demo importer compared "verified" to "viewed" and wrote five extra
    # records after review. Only skip that exact sequence with no attached file.
    if c["is_demo"]:
        for n, event in enumerate(events):
            if event["event_type"] == "viewed" and (
                [e["event_type"] for e in events[n + 1 : n + 6]] == order[4:9]
                and not events[n + 3].get("image_path")
                and events[n + 3]["detail"] == "Completion photograph attached."
            ):
                del events[n + 1 : n + 6]
                break
    if not any(e["event_type"] == "submitted" for e in events):
        events.insert(
            0,
            dict(
                id="start",
                event_type="submitted",
                actor_id=c["user_id"],
                detail=c["title"],
                created_at=c["submitted_at"],
            ),
        )
    updates = []
    shown = set()
    for event in events:
        ev = event["event_type"]
        s3_key = event.get("image_s3_key") if event.get("image_provider") == "s3" else None
        completion = None
        if s3_key and s3_key not in shown:
            shown.add(s3_key)
            if s3_key in photos:
                completion = photos[s3_key]["url"]
            else:
                completion = s3.get_public_url(s3_key, version=token(s3_key)[:12])
        actor = event["actor_id"]
        updates.append(
            dict(
                id=event["id"],
                label=EVENT_LABELS[ev],
                actor=accounts.get(actor, {}).get("name"),
                actorId=actor,
                at=_parse_iso(event["created_at"]) * 1000,
                completion=completion,
                detail=event["detail"],
                department=department,
                timestamp=_stamp_iso(event["created_at"]),
                status={"submitted": "reported", "viewed": "verified"}.get(ev, ev),
            )
        )
    notes = c.get("resolution_notes")
    if notes and not any(u["detail"] == notes for u in updates):
        updates.append(
            dict(
                id="notes",
                status="remark",
                label="Resolution remarks",
                detail=notes,
                department=department,
                timestamp="",
            )
        )
    for path, image in photos.items():
        if path not in shown:
            stamp = image["created_at"]
            updates.append(
                dict(
                    id=image["id"],
                    status="photo",
                    label=EVENT_LABELS["photo"],
                    detail="",
                    completion=image["url"],
                    department=department,
                    timestamp=_stamp_iso(stamp) if stamp else "",
                )
            )
    return updates


@router.get("/reports/{rid}/progress")
def progress(rid: uuid.UUID, user=Depends(_read_user)):
    admin = get_supabase_admin_client()
    img_cols = "id,storage_path,image_kind,alt_text,created_at,storage_provider,s3_key,thumbnail_key,etag"
    fields = f"""id,user_id,title,status,is_demo,submitted_at,department_id,assigned_officer_id,
        resolution_notes,resolution_image_url,departments(department_name),
        complaint_images({img_cols}),
        complaint_updates(id,event_type,actor_id,image_path,image_provider,image_s3_key,image_thumbnail_key,detail,created_at)"""
    result = (
        perf.scoped(admin.table("complaints").select(fields), user)
        .eq("id", str(rid))
        .eq("complaint_images.image_kind", "resolution")
        .maybe_single()
        .execute()
    )
    if not result or not result.data:
        raise HTTPException(404, "Complaint unavailable.")
    c = result.data
    accounts = {p["id"]: {"name": p["full_name"]} for p in perf.public_profiles()}
    department = (c.get("departments") or {}).get("department_name")
    return dict(
        status=DB_TO_UI_STATUS[c["status"]],
        department=department,
        officer=accounts.get(c["assigned_officer_id"], {}).get("name"),
        updates=_history(c, user, accounts, department or "Unassigned"),
    )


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


@router.get("/profiles/{author}/reports")
def profile_reports(author: uuid.UUID, impact: bool = False, user=Depends(_read_user)):
    """Report summaries for sorting across feed pages. Only the owner gets reaction previews."""
    own = str(author) == user["id"]
    if impact and not own:
        raise HTTPException(403, "Only the reporter can see affected citizens.")
    fields = "id,title,complaint_number,submitted_at,status,affected_count,locality_text,ward_id"
    if impact:
        fields += (
            ",recent:complaint_reactions(user_id,created_at),"
            "complaint_images(id,image_kind,storage_provider,s3_key,thumbnail_key,etag,created_at)"
        )

    def query():
        q = perf.scoped(get_supabase_admin_client().table("complaints").select(fields), user)
        q = q.eq("user_id", str(author))
        if not own:
            q = q.eq("is_public", True)
        if impact:
            q = (
                q.eq("recent.kind", "affected")
                .order("created_at", desc=True, foreign_table="recent")
                .order("user_id", foreign_table="recent")
                .limit(3, foreign_table="recent")
                .eq("complaint_images.image_kind", "evidence")
                .eq("complaint_images.storage_provider", "s3")
                .order("created_at", foreign_table="complaint_images")
                .limit(1, foreign_table="complaint_images")
            )
        return q.order("submitted_at", desc=True).order("id")

    wards = {w["id"]: w["ward_name"] for w in perf.reference("wards", "id,city,ward_name,ward_number")}
    result = []
    for row in perf.rows(query):
        item = dict(
            id=row["id"],
            ticketCode=row["complaint_number"],
            title=row["title"],
            status=DB_TO_UI_STATUS[row["status"]],
            affectedCount=row["affected_count"],
            locality=row["locality_text"] or wards.get(row["ward_id"], ""),
            createdAtMs=_parse_iso(row["submitted_at"]) * 1000,
        )
        if impact:
            item["recent"] = row["recent"]
            photo = next(iter(_pictures(row, "photo", user).values()), None)
            if photo:
                item.update(imageUrl=photo["url"], thumbnailUrl=photo["thumbnailUrl"])
        result.append(item)
    return result


@router.get("/profile/affected/search")
def affected_search(q: str, user=Depends(_read_user)):
    """Return matching report IDs, never the expanded member lists."""
    term = q.strip().lstrip("@").casefold()
    if not term or len(term) > 120:
        return []
    people = [
        p["id"]
        for p in perf.public_profiles()
        if term in p["full_name"].casefold() or term in p["username"].casefold()
    ]
    matches = set()
    for start in range(0, len(people), 75):
        ids = people[start : start + 75]
        rows = perf.rows(
            lambda: (
                get_supabase_admin_client()
                .table("complaints")
                .select("id,hit:complaint_reactions!inner()")
                .eq("user_id", user["id"])
                .is_("deleted_at", "null")
                .eq("hit.kind", "affected")
                .in_("hit.user_id", ids)
                .order("id")
            )
        )
        matches.update(row["id"] for row in rows)
    return sorted(matches)


@router.get("/profile/affected/{rid}")
def affected_page(rid: uuid.UUID, offset: int = 0, user=Depends(_read_user)):
    start = max(0, offset)
    rows = (
        get_supabase_admin_client()
        .table("complaint_reactions")
        .select("user_id,created_at,complaints!inner(user_id,deleted_at)")
        .eq("complaint_id", str(rid))
        .eq("kind", "affected")
        .eq("complaints.user_id", user["id"])
        .is_("complaints.deleted_at", "null")
        .order("created_at", desc=True)
        .order("user_id")
        .range(start, start + 20)
        .execute()
        .data
    )
    return {
        "items": [dict(user_id=r["user_id"], created_at=r["created_at"]) for r in rows[:20]],
        "hasMore": len(rows) > 20,
    }


@router.get("/state")
def state(
    request: Request,
    response: Response,
    offset: int = 0,
    limit: int = 24,
    focus: str = "",
    subset: Literal["active", "completed", "saved", "author", ""] = "",
    author: uuid.UUID | None = None,
    report_ids: str = "",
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
    return _feed_state(user, response, started, offset, limit, focus, subset, author, report_ids)


def _feed_state(user, response, started, offset=0, limit=24, focus="", subset="", author=None, report_ids=""):
    from . import communication as comm

    authenticated = time.monotonic()
    uid = user["id"]
    admin = get_supabase_admin_client()
    limit = min(60, max(1, limit))
    offset = max(0, offset)
    selected = []
    if report_ids:
        try:
            if subset != "author" or len(report_ids) > 740:
                raise ValueError()
            selected = [str(uuid.UUID(value)) for value in report_ids.split(",")]
        except ValueError as exc:
            raise HTTPException(400, "Invalid profile report selection.") from exc
    # Start independent reads while resolving inbox support for the complaints query.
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
            .select("id,type,title,description,created_at,complaint_id,is_read,complaints(deleted_at)")
            .eq("user_id", uid)
            .order("created_at", desc=True)
            .order("id"),
        )
        if not offset and not focus and not subset
        else None
    )
    topic = comm.inbox(uid)
    # One scoped embedding replaces independent scans of all four child tables.
    # Citizens only need the latest event for the digest and cache invalidation.
    # Municipal records use the history for completion dates, review and triage.
    event_fields = "id,event_type,detail,created_at"
    if user["staff"]:
        event_fields += ",actor_id,image_path,image_provider,image_s3_key,image_thumbnail_key"
    img_cols = "id,storage_path,image_kind,alt_text,created_at,storage_provider,s3_key,thumbnail_key,etag"
    fields = f"""id,complaint_number,user_id,department_id,ward_id,assigned_officer_id,
    title,description,category,priority,status,affected_count,ai_classification,locality_text,
    share_count,is_public,is_demo,submitted_at,image_url,
    complaint_images({img_cols}),
    complaint_updates({event_fields}),
    complaint_comments(id,user_id,body,created_at,deleted_at{",parent_id" if topic else ""}),
    complaint_reactions(user_id,kind,created_at)"""
    if user["staff"]:
        fields += ",resolution_notes,resolution_image_url"
    if topic:
        fields += ",complaint_chats(officer_id,closed_at,updated_at,chat_messages(count))"
    if subset == "saved":
        fields += ",saved:complaint_reactions!inner()"

    def complaints():
        q = perf.scoped(admin.table("complaints").select(fields),user)
        # Only the viewer's toggles are needed in the feed. The owner's
        # Affected By tab retrieves other citizens separately, on demand.
        q = q.eq("complaint_reactions.user_id", uid)
        if topic:
            q = q.eq("complaint_chats.chat_messages.recipient_id",uid).is_("complaint_chats.chat_messages.read_at","null").is_("complaint_chats.chat_messages.deleted_at","null")
        if subset in ("active", "completed"):
            closed = ["Awaiting Citizen Confirmation", "Confirmed Resolved"]
            q = q.in_("status", closed) if subset == "completed" else q.not_.in_("status", closed)
        elif subset == "author":
            q = q.eq("user_id", str(author or uid))
            if selected:
                q = q.in_("id", selected)
                if author and str(author) != uid:
                    q = q.eq("is_public", True)
        elif subset == "saved":
            q = q.eq("saved.user_id", uid).eq("saved.kind", "bookmark")
        if user["staff"]:
            q = q.order("priority")
        else:
            q = q.eq("complaint_images.image_kind", "evidence")
            q = (q.order("created_at", desc=True, foreign_table="complaint_updates")
                 .order("id", foreign_table="complaint_updates")
                 .limit(1, foreign_table="complaint_updates"))
        q = q.order("submitted_at", desc=True).order("id")
        if focus:
            try:
                uuid.UUID(focus)
            except ValueError:
                return []
            return q.eq("id", focus).execute().data or []
        return q.range(offset, offset + limit).execute().data or []

    batch = perf.reads.submit(complaints)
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
        avatar_url: str | None = None
        if r.get("profile_image_provider") == "s3" and r.get("profile_image_key"):
            avatar_key = r.get("profile_thumbnail_key") or r["profile_image_key"]
            avatar_url = s3.get_public_url(avatar_key, version=r.get("profile_image_version"))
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
            "avatar": avatar_url,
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
        dept_name = dept_obj["department_name"] if dept_obj else "Unassigned"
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
            "isPublic": c["is_public"],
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
        if topic and comm.allowed(c, user):
            thread = comm.active_thread(c, user)
            if thread or user["staff"]:
                issue["chat"] = dict(
                    version=thread["updated_at"] if thread else None,
                    started=bool(thread),
                    closed=bool(thread and thread["closed_at"]),
                    unread=thread["chat_messages"][0]["count"] if thread else 0,
                )
        issues[cid] = issue

    for c in comp_rows:
        issue = issues[c["id"]]
        for photo in _pictures(c, "photo", user).values():
            entry: dict[str, Any] = {"url": photo["url"], "alt": photo["alt"] or c["title"]}
            if photo.get("thumbnailUrl"):
                entry["thumbnailUrl"] = photo["thumbnailUrl"]
            issue["images"].append(entry)
            issue.setdefault("imageUrl", photo["url"])
            if photo.get("thumbnailUrl"):
                issue.setdefault("thumbnailUrl", photo["thumbnailUrl"])

    # Reactions
    rx_rows = children("complaint_reactions")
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

    # Comments
    comment_rows = children("complaint_comments")
    for cm in comment_rows:
        cid = cm["complaint_id"]
        if cid not in issues:
            continue
        issues[cid]["comments"].append(comm.comment(cm,accounts,uid,authority_ids))

    for c in comp_rows:
        issue = issues[c["id"]]
        if user["staff"]:
            issue["updates"] = _history(c, user, accounts, issue["department"])
            first_change = next((u for u in issue["updates"] if u["status"] == "priority"), None)
            if first_change:
                original = first_change["detail"].split(" → ")[0]
                if original in TARGETS:
                    issue["originalPriority"] = original
        elif c["complaint_updates"]:
            last = c["complaint_updates"][0]
            issue["progressVersion"] = last["id"]
            event = last["event_type"]
            if event != "submitted":
                if c["is_demo"] and c["status"] == "Viewed" and event == "resolved":
                    # Affected older demo imports have a spurious resolution.
                    issue["latestUpdate"] = {"label": EVENT_LABELS["viewed"], "detail": ""}
                else:
                    issue["latestUpdate"] = {"label": EVENT_LABELS[event], "detail": last["detail"]}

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
        if not (n.get("complaints") or {}).get("deleted_at")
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
        "inboxTopic":topic,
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
        "followingHandles": following_handles,
    }
