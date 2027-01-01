"""Amazon S3 & CloudFront storage service for CivicConnect (server-side only).

Security invariants:
- AWS credentials are read strictly from server environment variables (or IAM roles).
- The S3 bucket stays private with Block Public Access enabled.
- Public feed/evidence/profile images are served via CloudFront OAC URLs.
- Private chat attachments (``chat-attachments/``) NEVER receive unrestricted
  CloudFront URLs; they are served only through short-lived signed GET URLs
  after application-level authorisation.
- Fails gracefully to legacy Supabase Storage when AWS env vars are unset.
"""

from __future__ import annotations

import hashlib
import os
import re
import uuid
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path
from typing import Any
from urllib.parse import quote

from PIL import Image, ImageOps

try:
    from dotenv import load_dotenv

    _PROJECT_ROOT = Path(__file__).resolve().parents[3]
    load_dotenv(_PROJECT_ROOT / ".env", override=False)
    load_dotenv(_PROJECT_ROOT / "backend" / ".env", override=False)
except ImportError:
    pass

try:
    import boto3
    from botocore.config import Config as BotoConfig
    from botocore.exceptions import ClientError
except ImportError:  # pragma: no cover - optional until boto3 is installed
    boto3 = None  # type: ignore[assignment]
    BotoConfig = None  # type: ignore[assignment]
    ClientError = Exception  # type: ignore[misc,assignment]

MAX_IMAGE_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_IMAGE_PIXELS = 20_000_000

ALLOWED_CONTENT_TYPES: dict[str, str] = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}

PREFIXES: dict[str, str] = {
    "complaint": "complaints/",
    "resolution": "resolutions/",
    "profile": "profiles/",
    "chat": "chat-attachments/",
    "thumbnail": "thumbnails/",
}

PUBLIC_PREFIXES = ("complaints/", "resolutions/", "profiles/", "thumbnails/")
PRIVATE_PREFIXES = ("chat-attachments/",)

PUBLIC_CACHE_CONTROL = "public, max-age=31536000, immutable"
PRIVATE_CACHE_CONTROL = "private, no-store"

_SAFE_KEY_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9/_.-]{0,512}$")


def _is_placeholder(value: str) -> bool:
    lower = value.strip().lower()
    return (
        not lower
        or lower.startswith("your_")
        or "your-aws" in lower
        or "your_private_s3" in lower
        or "your_cloudfront" in lower
        or "replace-with" in lower
    )


def _normalize_domain(domain: str) -> str:
    cleaned = domain.strip()
    if _is_placeholder(cleaned):
        return ""
    cleaned = re.sub(r"^https?://", "", cleaned, flags=re.IGNORECASE)
    return cleaned.split("/", 1)[0].strip()


@dataclass(frozen=True)
class S3Config:
    region: str
    bucket: str
    cloudfront_domain: str
    access_key_id: str
    secret_access_key: str
    session_token: str
    presign_expires: int
    private_url_expires: int
    enabled_mode: str

    @property
    def is_configured(self) -> bool:
        if _is_placeholder(self.bucket):
            return False
        return True

    @property
    def has_cloudfront(self) -> bool:
        return bool(self.cloudfront_domain)

    @property
    def has_explicit_keys(self) -> bool:
        return not _is_placeholder(self.access_key_id) and not _is_placeholder(self.secret_access_key)


def get_s3_config() -> S3Config:
    def _int_env(name: str, default: int, minimum: int, maximum: int) -> int:
        raw = os.getenv(name, "").strip()
        try:
            value = int(raw) if raw else default
        except ValueError:
            value = default
        return max(minimum, min(maximum, value))

    return S3Config(
        region=os.getenv("AWS_REGION", "ap-south-1").strip() or "ap-south-1",
        bucket=os.getenv("AWS_S3_BUCKET_NAME", "").strip(),
        cloudfront_domain=_normalize_domain(os.getenv("AWS_CLOUDFRONT_DOMAIN", "")),
        access_key_id=os.getenv("AWS_ACCESS_KEY_ID", "").strip(),
        secret_access_key=os.getenv("AWS_SECRET_ACCESS_KEY", "").strip(),
        session_token=os.getenv("AWS_SESSION_TOKEN", "").strip(),
        presign_expires=_int_env("AWS_PRESIGN_EXPIRES_SECONDS", 300, 60, 900),
        private_url_expires=_int_env("AWS_PRIVATE_URL_EXPIRES_SECONDS", 120, 30, 600),
        enabled_mode="s3_only",
    )


def is_s3_ready() -> bool:
    return boto3 is not None and get_s3_config().is_configured


_s3_client: Any = None
_s3_client_sig: tuple[str, str, str, str] | None = None


def get_s3_client() -> Any:
    """Return a reusable boto3 S3 client using regional endpoint, SigV4 & virtual-hosted addressing."""
    global _s3_client, _s3_client_sig
    cfg = get_s3_config()
    if not cfg.is_configured:
        raise RuntimeError("Amazon S3 is not configured. Set AWS_S3_BUCKET_NAME in backend .env.")
    if boto3 is None:
        raise RuntimeError("boto3 is not installed. Run: pip install -r backend/requirements.txt")

    endpoint_url = f"https://s3.{cfg.region}.amazonaws.com"
    sig = (cfg.region, cfg.bucket, endpoint_url, cfg.access_key_id, cfg.session_token)
    if _s3_client is not None and _s3_client_sig == sig:
        return _s3_client

    kwargs: dict[str, Any] = {
        "region_name": cfg.region,
        "endpoint_url": endpoint_url,
        "config": BotoConfig(
            signature_version="s3v4",
            s3={"addressing_style": "virtual"},
            retries={"max_attempts": 3, "mode": "standard"},
            connect_timeout=5,
            read_timeout=15,
        ),
    }
    if cfg.has_explicit_keys:
        kwargs["aws_access_key_id"] = cfg.access_key_id
        kwargs["aws_secret_access_key"] = cfg.secret_access_key
        if cfg.session_token:
            kwargs["aws_session_token"] = cfg.session_token

    _s3_client = boto3.client("s3", **kwargs)
    _s3_client_sig = sig
    return _s3_client


def validate_object_key(key: str) -> str:
    cleaned = key.strip().lstrip("/")
    if (
        not cleaned
        or ".." in cleaned.split("/")
        or "\\" in cleaned
        or not _SAFE_KEY_RE.match(cleaned)
    ):
        raise ValueError("Invalid S3 object key.")
    if not cleaned.startswith(PUBLIC_PREFIXES + PRIVATE_PREFIXES):
        raise ValueError("Object key is outside allowed CivicConnect prefixes.")
    return cleaned


def is_private_key(key: str) -> bool:
    return key.strip().lstrip("/").startswith(PRIVATE_PREFIXES)


def validate_upload_spec(kind: str, content_type: str, file_size: int) -> tuple[str, str]:
    if kind not in ("complaint", "resolution", "profile", "chat"):
        raise ValueError("Unsupported upload category.")
    mime = content_type.strip().lower()
    if mime not in ALLOWED_CONTENT_TYPES:
        raise ValueError("Only JPG, PNG, and WebP images are supported.")
    if not (0 < int(file_size) <= MAX_IMAGE_BYTES):
        raise ValueError("Image must be between 1 byte and 5 MB.")
    return mime, ALLOWED_CONTENT_TYPES[mime]


def make_object_key(kind: str, scope_id: str, content_type: str) -> str:
    mime, ext = validate_upload_spec(kind, content_type, 1)
    _ = mime
    safe_scope = re.sub(r"[^a-zA-Z0-9_-]", "", str(scope_id))[:64] or "general"
    prefix = PREFIXES[kind]
    return f"{prefix}{safe_scope}/{uuid.uuid4()}.{ext}"


def make_thumbnail_key(object_key: str) -> str:
    cleaned = validate_object_key(object_key)
    if cleaned.startswith("thumbnails/"):
        return cleaned
    stem = cleaned.rsplit(".", 1)[0]
    return f"thumbnails/{stem}.webp"


def make_webp_thumbnail(raw_bytes: bytes, max_size: int = 480, quality: int = 78) -> bytes:
    with Image.open(BytesIO(raw_bytes)) as im:
        if im.width * im.height > MAX_IMAGE_PIXELS:
            raise ValueError("Image dimensions exceed 20 megapixels.")
        im = ImageOps.exif_transpose(im)
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGB")
        im.thumbnail((max_size, max_size), Image.Resampling.LANCZOS)
        out = BytesIO()
        im.save(out, format="WEBP", quality=quality, method=4)
        return out.getvalue()


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def create_presigned_upload(
    *,
    kind: str,
    scope_id: str,
    content_type: str,
    file_size: int,
) -> dict[str, Any]:
    mime, _ = validate_upload_spec(kind, content_type, file_size)
    cfg = get_s3_config()
    object_key = make_object_key(kind, scope_id, mime)
    private = kind == "chat"
    cache_control = PRIVATE_CACHE_CONTROL if private else PUBLIC_CACHE_CONTROL
    params = {
        "Bucket": cfg.bucket,
        "Key": object_key,
        "ContentType": mime,
        "CacheControl": cache_control,
    }
    url = get_s3_client().generate_presigned_url(
        ClientMethod="put_object",
        Params=params,
        ExpiresIn=cfg.presign_expires,
        HttpMethod="PUT",
    )
    return {
        "url": url,
        "method": "PUT",
        "headers": {
            "Content-Type": mime,
            "Cache-Control": cache_control,
        },
        "objectKey": object_key,
        "thumbnailKey": None if private else make_thumbnail_key(object_key),
        "expiresIn": cfg.presign_expires,
        "isPrivate": private,
    }


def upload_bytes(
    key: str,
    data: bytes,
    content_type: str,
    *,
    cache_control: str | None = None,
    metadata: dict[str, str] | None = None,
) -> dict[str, Any]:
    cleaned = validate_object_key(key)
    cfg = get_s3_config()
    cc = cache_control or (PRIVATE_CACHE_CONTROL if is_private_key(cleaned) else PUBLIC_CACHE_CONTROL)
    digest = sha256_hex(data)
    meta = {"sha256": digest, **(metadata or {})}
    res = get_s3_client().put_object(
        Bucket=cfg.bucket,
        Key=cleaned,
        Body=data,
        ContentType=content_type,
        CacheControl=cc,
        Metadata=meta,
    )
    return {
        "object_key": cleaned,
        "etag": str(res.get("ETag", "")).strip('"'),
        "file_size": len(data),
        "sha256": digest,
        "content_type": content_type,
    }


def head_object(key: str) -> dict[str, Any] | None:
    cleaned = validate_object_key(key)
    cfg = get_s3_config()
    try:
        res = get_s3_client().head_object(Bucket=cfg.bucket, Key=cleaned)
        return {
            "object_key": cleaned,
            "content_type": res.get("ContentType") or "application/octet-stream",
            "file_size": int(res.get("ContentLength") or 0),
            "etag": str(res.get("ETag", "")).strip('"'),
            "metadata": res.get("Metadata") or {},
        }
    except ClientError as exc:
        code = str(exc.response.get("Error", {}).get("Code", ""))
        if code in ("404", "NoSuchKey", "NotFound"):
            return None
        raise


def download_bytes(key: str) -> bytes:
    cleaned = validate_object_key(key)
    cfg = get_s3_config()
    res = get_s3_client().get_object(Bucket=cfg.bucket, Key=cleaned)
    return res["Body"].read()


def ensure_thumbnail(object_key: str, raw_bytes: bytes | None = None) -> tuple[str, int]:
    """Generate and upload a 480px WebP thumbnail under thumbnails/. Returns (key, size)."""
    cleaned = validate_object_key(object_key)
    if is_private_key(cleaned):
        raise ValueError("Thumbnails are not generated for private chat attachments.")
    thumb_key = make_thumbnail_key(cleaned)
    payload = raw_bytes if raw_bytes is not None else download_bytes(cleaned)
    thumb_bytes = make_webp_thumbnail(payload, max_size=480, quality=78)
    upload_bytes(
        thumb_key,
        thumb_bytes,
        "image/webp",
        cache_control=PUBLIC_CACHE_CONTROL,
        metadata={"source-key": cleaned},
    )
    return thumb_key, len(thumb_bytes)


def get_public_url(object_key: str, *, version: str | None = None) -> str:
    """Return a versioned HTTPS CloudFront URL for a public S3 object.

    Strictly forbids generating unrestricted URLs for private chat attachments.
    """
    cleaned = validate_object_key(object_key)
    if is_private_key(cleaned):
        raise ValueError("Private chat attachments cannot use unrestricted CloudFront URLs.")
    cfg = get_s3_config()
    if cfg.has_cloudfront:
        url = f"https://{cfg.cloudfront_domain}/{quote(cleaned, safe='/')}"
        if version:
            url += f"?v={quote(version, safe='')}"
        return url
    # If CloudFront domain isn't set yet, return a short-lived S3 presigned GET URL
    # so the private bucket stays protected while still displaying the image.
    return get_private_url(cleaned, cache_control=PUBLIC_CACHE_CONTROL)


def get_private_url(
    object_key: str,
    *,
    expires_in: int | None = None,
    cache_control: str = PRIVATE_CACHE_CONTROL,
) -> str:
    """Return a short-lived presigned S3 GET URL for authorized private access."""
    cleaned = validate_object_key(object_key)
    cfg = get_s3_config()
    ttl = expires_in if expires_in is not None else cfg.private_url_expires
    return get_s3_client().generate_presigned_url(
        ClientMethod="get_object",
        Params={
            "Bucket": cfg.bucket,
            "Key": cleaned,
            "ResponseCacheControl": cache_control,
        },
        ExpiresIn=ttl,
        HttpMethod="GET",
    )


def object_url(
    object_key: str,
    *,
    private: bool = False,
    version: str | None = None,
) -> str:
    if private or is_private_key(object_key):
        return get_private_url(object_key)
    return get_public_url(object_key, version=version)


def verify_uploaded_object(key: str) -> dict[str, Any]:
    """Verify an object uploaded via presigned PUT satisfies size and MIME rules."""
    cleaned = validate_object_key(key)
    meta = head_object(cleaned)
    if not meta:
        raise ValueError("Uploaded image was not found in storage.")
    mime = (meta["content_type"] or "").split(";", 1)[0].strip().lower()
    if mime not in ALLOWED_CONTENT_TYPES:
        raise ValueError("Uploaded file is not a permitted JPG, PNG, or WebP image.")
    if not (0 < meta["file_size"] <= MAX_IMAGE_BYTES):
        raise ValueError("Uploaded image exceeds the 5 MB size limit.")
    return meta


def public_status() -> dict[str, Any]:
    """Safe non-secret status payload for the frontend and health diagnostics."""
    cfg = get_s3_config()
    ready = is_s3_ready()
    return {
        "provider": "s3",
        "s3Configured": ready,
        "cloudfrontDomain": cfg.cloudfront_domain if (ready and cfg.has_cloudfront) else None,
        "region": cfg.region if ready else None,
        "maxBytes": MAX_IMAGE_BYTES,
        "allowedTypes": list(ALLOWED_CONTENT_TYPES.keys()),
    }
