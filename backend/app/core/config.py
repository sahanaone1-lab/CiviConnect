"""Deployment settings shared by API routes and server-side clients."""
import os
from pathlib import Path
from urllib.parse import urlsplit

from dotenv import load_dotenv


def production() -> bool:
    return os.getenv("APP_ENV") == "production" or os.getenv("RENDER") == "true"


if not production():
    backend = Path(__file__).resolve().parents[2]
    load_dotenv(backend / ".env", override=False)
    if not production():
        load_dotenv(backend.parent / ".env", override=False)  # Existing local checkouts


def identity_secret() -> str:
    value = os.getenv("IDENTITY_HASH_SECRET") or os.getenv("SECRET_KEY", "")
    if production() and (len(value.strip()) < 32 or value.startswith("replace-with")):
        raise RuntimeError("Set a stable, private IDENTITY_HASH_SECRET of at least 32 characters.")
    return value or "civic-dev-only-secret"


def secure_cookies() -> bool:
    return production() or os.getenv("CIVIC_HTTPS") == "1"


def allowed_origins() -> list[str]:
    default = "" if production() else "http://localhost:5173,http://127.0.0.1:5173"
    origins = []
    for item in os.getenv("CORS_ORIGINS", default).split(","):
        origin = item.strip().rstrip("/")
        if not origin:
            continue
        url = urlsplit(origin)
        local = url.hostname in ("localhost", "127.0.0.1", "::1")
        if (not url.hostname or url.username is not None or "*" in origin
                or url.path or url.query or url.fragment or any(c.isspace() for c in origin)
                or (url.scheme != "https" and not (local and url.scheme == "http"))):
            raise RuntimeError("CORS_ORIGINS must contain exact HTTPS origins or local dev origins.")
        origins.append(origin)
    if production() and not any(urlsplit(o).hostname not in ("localhost", "127.0.0.1", "::1")
                                for o in origins):
        raise RuntimeError("CORS_ORIGINS must include the production frontend HTTPS origin.")
    return origins


def validate_production() -> None:
    if not production():
        return
    from .supabase_client import get_config
    from ..services.s3_storage import get_s3_config

    identity_secret()
    supabase = get_config()
    if not supabase.has_service_role or not supabase.host or not supabase.url.startswith("https://"):
        raise RuntimeError("Configure SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY.")
    aws = get_s3_config()
    if aws.region != "ap-south-1" or not aws.is_configured or not aws.has_cloudfront:
        raise RuntimeError("Set AWS_REGION=ap-south-1, AWS_S3_BUCKET_NAME and AWS_CLOUDFRONT_DOMAIN.")
    if not aws.has_explicit_keys:
        raise RuntimeError("Set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY on Render.")
