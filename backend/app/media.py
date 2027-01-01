"""Media upload & URL endpoints backed by Amazon S3 + CloudFront (with Supabase fallback)."""

from __future__ import annotations

import logging
from typing import Literal
from uuid import UUID

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

from . import api, communication as comm
from .core.supabase_client import get_supabase_admin_client as db
from .services import s3_storage as s3

logger = logging.getLogger(__name__)
router = api.router


def record_media_asset(
    *,
    object_key: str,
    thumbnail_key: str | None,
    category: str,
    content_type: str,
    file_size: int,
    user_id: str,
    complaint_id: str | None = None,
    is_private: bool = False,
    etag: str | None = None,
    sha256: str | None = None,
    source_path: str | None = None,
) -> None:
    """Best-effort write to public.media_assets (safe before migration 011 is applied)."""
    try:
        db().table("media_assets").upsert(
            {
                "object_key": object_key,
                "thumbnail_key": thumbnail_key,
                "storage_provider": "s3",
                "category": category,
                "content_type": content_type,
                "file_size": int(file_size),
                "sha256": sha256,
                "etag": etag,
                "complaint_id": complaint_id,
                "user_id": user_id,
                "is_private": is_private,
                "source_path": source_path,
            },
            on_conflict="object_key",
        ).execute()
    except Exception:  # noqa: BLE001
        logger.debug("Skipping media_assets upsert (migration 011 may not be applied yet)", exc_info=True)


def _authorize_upload(kind: str, complaint_id: UUID | None, user: dict) -> str:
    uid = user["id"]
    if kind == "profile":
        return uid
    if kind == "complaint":
        return str(complaint_id) if complaint_id else uid
    if not complaint_id:
        raise HTTPException(400, "A complaint ID is required for this upload.")
    c = comm.report(complaint_id, user, use_cache=False)
    if kind == "resolution":
        if not user["staff"] or not api._authority_can_access(user, c):
            raise HTTPException(403, "Only authorised department staff can upload resolution photos.")
        return str(complaint_id)
    if kind == "chat":
        if not comm.allowed(c, user):
            raise HTTPException(403, "You are not authorised to attach photos to this conversation.")
        return str(complaint_id)
    raise HTTPException(400, "Unsupported upload type.")


def _assert_key_matches_scope(object_key: str, kind: str, scope_id: str, user: dict) -> str:
    cleaned = s3.validate_object_key(object_key)
    expected_prefix = f"{s3.PREFIXES[kind]}{scope_id}/"
    # Complaint photos may be pre-uploaded before the complaint UUID exists,
    # so they are scoped under complaints/<uploader_uid>/...
    alt_prefix = f"{s3.PREFIXES[kind]}{user['id']}/" if kind == "complaint" else None
    if not cleaned.startswith(expected_prefix) and not (alt_prefix and cleaned.startswith(alt_prefix)):
        raise HTTPException(403, "Object key does not match your upload scope.")
    return cleaned


class PresignRequest(BaseModel):
    kind: Literal["complaint", "resolution", "profile", "chat"]
    contentType: str = Field(max_length=64)
    fileSize: int = Field(gt=0, le=s3.MAX_IMAGE_BYTES)
    complaintId: UUID | None = None


class CompleteUploadRequest(BaseModel):
    kind: Literal["complaint", "resolution", "profile", "chat"]
    objectKey: str = Field(max_length=512)
    complaintId: UUID | None = None


@router.get("/media/config")
def media_config(user=Depends(api._read_user)):
    _ = user
    return s3.public_status()


@router.post("/media/presign")
def presign_upload(body: PresignRequest, user=Depends(api._read_user)):
    if not s3.is_s3_ready():
        raise HTTPException(503, "Direct S3 uploads are not configured yet.")
    scope_id = _authorize_upload(body.kind, body.complaintId, user)
    try:
        return s3.create_presigned_upload(
            kind=body.kind,
            scope_id=scope_id,
            content_type=body.contentType,
            file_size=body.fileSize,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc


@router.post("/media/complete")
def complete_upload(body: CompleteUploadRequest, user=Depends(api._read_user)):
    if not s3.is_s3_ready():
        raise HTTPException(503, "Direct S3 uploads are not configured yet.")
    scope_id = _authorize_upload(body.kind, body.complaintId, user)
    try:
        cleaned = _assert_key_matches_scope(body.objectKey, body.kind, scope_id, user)
        meta = s3.verify_uploaded_object(cleaned)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc

    private = body.kind == "chat"
    thumb_key: str | None = None
    if not private:
        try:
            thumb_key, _ = s3.ensure_thumbnail(cleaned)
        except Exception:  # noqa: BLE001 - thumbnail failure must not reject original upload
            logger.warning("Failed to create WebP thumbnail for %s", cleaned, exc_info=True)

    record_media_asset(
        object_key=cleaned,
        thumbnail_key=thumb_key,
        category=body.kind,
        content_type=meta["content_type"],
        file_size=meta["file_size"],
        user_id=user["id"],
        complaint_id=str(body.complaintId) if body.complaintId else None,
        is_private=private,
        etag=meta["etag"],
    )

    version = (meta["etag"] or "")[:12] or None
    return {
        "objectKey": cleaned,
        "thumbnailKey": thumb_key,
        "contentType": meta["content_type"],
        "fileSize": meta["file_size"],
        "etag": meta["etag"],
        "url": s3.object_url(cleaned, private=private, version=version),
        "thumbnailUrl": s3.get_public_url(thumb_key, version=version) if thumb_key else None,
    }
