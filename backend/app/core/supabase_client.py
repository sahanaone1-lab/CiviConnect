"""Reusable Supabase PostgreSQL client configuration (server-side).

Environment variables read from CiviConnect/.env (or process environment):
  - SUPABASE_URL:              Project URL (e.g. https://<ref>.supabase.co)
  - SUPABASE_ANON_KEY:         Publishable or anon public key (respects RLS)
  - SUPABASE_SERVICE_ROLE_KEY: Server-only key for privileged operations (NEVER expose to frontend)
  - SUPABASE_COMPLAINT_BUCKET: Optional override (default: complaint-images)
  - SUPABASE_RESOLUTION_BUCKET: Optional override (default: resolution-images)
"""

from __future__ import annotations

import os
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

try:
    from dotenv import load_dotenv

    _PROJECT_ROOT = Path(__file__).resolve().parents[3]
    load_dotenv(_PROJECT_ROOT / ".env", override=False)
    load_dotenv(_PROJECT_ROOT / "backend" / ".env", override=False)
except ImportError:
    # python-dotenv is optional during initial bootstrap; process env still works.
    pass

try:
    from supabase import Client, ClientOptions, create_client
except ImportError:  # pragma: no cover - graceful handling until pip install completes
    Client = Any  # type: ignore[misc,assignment]
    ClientOptions = None  # type: ignore[misc,assignment]
    create_client = None  # type: ignore[assignment]


def _is_placeholder(value: str) -> bool:
    lower = value.strip().lower()
    return not lower or "your_supabase" in lower or "your-project" in lower or "replace-with" in lower


@dataclass(frozen=True)
class SupabaseConfig:
    url: str
    anon_key: str
    service_role_key: str
    complaint_bucket: str
    resolution_bucket: str

    @property
    def is_configured(self) -> bool:
        return not _is_placeholder(self.url) and not _is_placeholder(self.anon_key)

    @property
    def has_service_role(self) -> bool:
        return self.is_configured and not _is_placeholder(self.service_role_key)

    @property
    def host(self) -> str:
        try:
            return urlparse(self.url).hostname or ""
        except ValueError:
            return ""


def get_config() -> SupabaseConfig:
    return SupabaseConfig(
        url=os.getenv("SUPABASE_URL", "").strip(),
        anon_key=os.getenv("SUPABASE_ANON_KEY", "").strip(),
        service_role_key=os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip(),
        complaint_bucket=os.getenv("SUPABASE_COMPLAINT_BUCKET", "complaint-images").strip()
        or "complaint-images",
        resolution_bucket=os.getenv("SUPABASE_RESOLUTION_BUCKET", "resolution-images").strip()
        or "resolution-images",
    )


class SupabaseNotConfiguredError(RuntimeError):
    """Raised when Supabase operations are attempted without valid credentials."""


def _ensure_sdk() -> None:
    if create_client is None:
        raise SupabaseNotConfiguredError(
            "The 'supabase' Python package is not installed. Run: pip install -r backend/requirements.txt"
        )


_anon_client: Client | None = None
_admin_client: Client | None = None


def get_supabase_client() -> Client:
    """Return a reusable Supabase client using the anon/publishable key (RLS enforced)."""
    global _anon_client
    cfg = get_config()
    if not cfg.is_configured:
        raise SupabaseNotConfiguredError(
            "Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in CiviConnect/.env."
        )
    _ensure_sdk()
    if _anon_client is None:
        _anon_client = create_client(cfg.url, cfg.anon_key)
    return _anon_client


def auth_client() -> Client:
    """Sign-in and token rotation change SDK state, so never share this client."""
    cfg = get_config()
    _ensure_sdk()
    return create_client(
        cfg.url, cfg.anon_key, options=ClientOptions(auto_refresh_token=False, persist_session=False)
    )


def get_supabase_user_client(access_token: str) -> Client:
    """Return a per-request Supabase client scoped to the authenticated user's JWT (RLS enforced)."""
    cfg = get_config()
    if not cfg.is_configured:
        raise SupabaseNotConfiguredError(
            "Supabase is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY in CiviConnect/.env."
        )
    _ensure_sdk()
    options = ClientOptions(headers={"Authorization": f"Bearer {access_token}"})
    return create_client(cfg.url, cfg.anon_key, options=options)


def get_supabase_admin_client() -> Client:
    """Return a server-only Supabase client using the service role key.

    NEVER expose this client or SUPABASE_SERVICE_ROLE_KEY to frontend code.
    """
    global _admin_client
    cfg = get_config()
    if not cfg.has_service_role:
        raise SupabaseNotConfiguredError(
            "SUPABASE_SERVICE_ROLE_KEY is not configured in CiviConnect/.env (server-only)."
        )
    _ensure_sdk()
    if _admin_client is None:
        _admin_client = create_client(
            cfg.url, cfg.service_role_key, options=ClientOptions(postgrest_client_timeout=10)
        )
    return _admin_client


def test_connection() -> dict[str, Any]:
    """Verify real connectivity to Supabase PostgreSQL. Never fakes success."""
    cfg = get_config()
    if not cfg.is_configured:
        return {
            "configured": False,
            "connected": False,
            "mode": "sqlite_fallback",
            "sdk_installed": create_client is not None,
            "message": "SUPABASE_URL and SUPABASE_ANON_KEY are not configured yet.",
        }
    if create_client is None:
        return {
            "configured": True,
            "connected": False,
            "mode": "unready",
            "sdk_installed": False,
            "host": cfg.host,
            "message": "Install Python dependencies first: pip install -r backend/requirements.txt",
        }
    started = time.monotonic()
    try:
        client = get_supabase_client()
        result = client.table("departments").select("id", count="exact").limit(1).execute()
        return {
            "configured": True,
            "connected": True,
            "mode": "supabase",
            "sdk_installed": True,
            "host": cfg.host,
            "departments_count": result.count,
            "service_role_configured": cfg.has_service_role,
            "latency_ms": round((time.monotonic() - started) * 1000, 1),
            "message": "Connected to Supabase PostgreSQL successfully.",
        }
    except Exception as exc:  # noqa: BLE001 - report real diagnostic message
        return {
            "configured": True,
            "connected": False,
            "mode": "error",
            "sdk_installed": True,
            "host": cfg.host,
            "message": f"Supabase connection failed: {exc}",
        }
