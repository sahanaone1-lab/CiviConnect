"""Server-side Supabase PostgreSQL service helpers for CivicConnect."""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import uuid
from typing import Any

from ..core.supabase_client import (
    get_config,
    get_supabase_admin_client,
    get_supabase_client,
    get_supabase_user_client,
)

UI_TO_DB_CATEGORY: dict[str, str] = {
    "Roads & Potholes": "Road pothole",
    "Drainage & Waterlogging": "Drainage overflow",
    "Water Leakage": "Water leakage",
    "Garbage & Sanitation": "Garbage overflow",
    "Streetlights": "Streetlight failure",
    "Footpaths & Parks": "Footpath damage",
    "Other": "Other civic issues",
}

VALID_CATEGORIES = frozenset(
    {
        "Road pothole",
        "Drainage overflow",
        "Water leakage",
        "Garbage overflow",
        "Streetlight failure",
        "Road damage",
        "Footpath damage",
        "Other civic issues",
    }
)

VALID_STATUSES = frozenset(
    {
        "Submitted",
        "Viewed",
        "In Progress",
        "Awaiting Citizen Confirmation",
        "Confirmed Resolved",
        "Reopened",
    }
)

VALID_PRIORITIES = frozenset({"critical", "high", "low"})

ALLOWED_IMAGE_MIMES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB


def hash_fictional_identity(raw_id: str) -> str:
    """Hash a synthetic 12-digit test ID (starting with 0000) via HMAC-SHA256.

    Raw Aadhaar numbers are NEVER accepted or stored in plaintext.
    """
    normalized = raw_id.replace(" ", "").strip()
    if not re.fullmatch(r"0000[0-9]{8}", normalized):
        raise ValueError("Only fictional 12-digit test IDs starting with 0000 are permitted.")
    secret = os.getenv("IDENTITY_HASH_SECRET", os.getenv("SECRET_KEY", "civic-dev-only-secret"))
    return hmac.new(secret.encode("utf-8"), normalized.encode("utf-8"), hashlib.sha256).hexdigest()


def list_departments(active_only: bool = True) -> list[dict[str, Any]]:
    client = get_supabase_client()
    query = client.table("departments").select("*")
    if active_only:
        query = query.eq("is_active", True)
    result = query.order("department_name").execute()
    return result.data or []


def list_wards(city: str | None = None) -> list[dict[str, Any]]:
    client = get_supabase_client()
    query = client.table("wards").select("*")
    if city:
        query = query.ilike("city", city.strip())
    result = query.order("city").order("ward_number").execute()
    return result.data or []


def list_complaints(
    *,
    access_token: str | None = None,
    department_id: str | None = None,
    ward_id: str | None = None,
    status: str | None = None,
    priority: str | None = None,
) -> list[dict[str, Any]]:
    """Fetch complaints using the caller's JWT (RLS enforced).

    Rejects unauthenticated requests when no JWT is provided.
    """
    if not access_token:
        raise PermissionError("A valid Supabase user session token is required.")
    client = get_supabase_user_client(access_token)
    query = client.table("complaints").select("*").is_("deleted_at", "null")
    if department_id:
        query = query.eq("department_id", department_id)
    if ward_id:
        query = query.eq("ward_id", ward_id)
    if status:
        if status not in VALID_STATUSES:
            raise ValueError(f"Invalid complaint status: {status}")
        query = query.eq("status", status)
    if priority:
        if priority not in VALID_PRIORITIES:
            raise ValueError(f"Invalid priority: {priority}")
        query = query.eq("priority", priority)
    result = query.order("submitted_at", desc=True).execute()
    return result.data or []


def create_complaint(
    *,
    access_token: str,
    user_id: str,
    title: str,
    description: str,
    category: str,
    ward_id: str | None = None,
    locality_text: str = "",
    image_url: str | None = None,
    latitude: float | None = None,
    longitude: float | None = None,
) -> dict[str, Any]:
    mapped_category = UI_TO_DB_CATEGORY.get(category, category)
    if mapped_category not in VALID_CATEGORIES:
        raise ValueError(f"Unsupported complaint category: {category}")
    client = get_supabase_user_client(access_token)
    payload: dict[str, Any] = {
        "user_id": user_id,
        "title": title.strip(),
        "description": description.strip(),
        "category": mapped_category,
        "ward_id": ward_id,
        "locality_text": locality_text.strip(),
        "image_url": image_url,
        "latitude": latitude,
        "longitude": longitude,
        "priority": "low",
        "status": "Submitted",
    }
    result = client.table("complaints").insert(payload).execute()
    if not result.data:
        raise RuntimeError("Complaint insert returned no record.")
    return result.data[0]


def upload_image(
    *,
    access_token: str,
    content: bytes,
    content_type: str,
    kind: str = "complaint",
    complaint_id: str | None = None,
) -> str:
    """Validate and upload an image to private Supabase Storage with a non-PII UUID path."""
    ext = ALLOWED_IMAGE_MIMES.get(content_type.lower())
    if not ext:
        raise ValueError("Unsupported file type. Upload JPEG, PNG, or WebP images only.")
    if not content or len(content) > MAX_IMAGE_BYTES:
        raise ValueError("Image must be non-empty and no larger than 5 MB.")

    cfg = get_config()
    if kind == "resolution":
        bucket = cfg.resolution_bucket
        prefix = f"resolutions/{complaint_id or uuid.uuid4()}"
    else:
        bucket = cfg.complaint_bucket
        prefix = "complaints"

    storage_path = f"{prefix}/{uuid.uuid4()}.{ext}"
    client = get_supabase_user_client(access_token)
    client.storage.from_(bucket).upload(
        storage_path,
        content,
        file_options={"content-type": content_type, "upsert": "false"},
    )
    return storage_path


def assign_department_server_side(complaint_id: str, department_code: str) -> dict[str, Any]:
    """Server-only department routing using SUPABASE_SERVICE_ROLE_KEY."""
    admin = get_supabase_admin_client()
    dept = (
        admin.table("departments")
        .select("id")
        .eq("department_code", department_code)
        .single()
        .execute()
    )
    if not dept.data:
        raise ValueError(f"Department code not found: {department_code}")
    updated = (
        admin.table("complaints")
        .update({"department_id": dept.data["id"]})
        .eq("id", complaint_id)
        .execute()
    )
    if not updated.data:
        raise RuntimeError("Failed to assign department to complaint.")
    return updated.data[0]
