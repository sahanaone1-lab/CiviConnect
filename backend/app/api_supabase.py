"""FastAPI router exposing Supabase PostgreSQL diagnostics and REST endpoints.

Mounted at /api/db without altering existing /api/* SQLite routes or UI behavior.
All privileged operations require verified Supabase JWTs so PostgreSQL RLS
remains enforced end-to-end.
"""

from __future__ import annotations

from fastapi import APIRouter, Header, HTTPException, Query
from fastapi.responses import JSONResponse

from .core.supabase_client import SupabaseNotConfiguredError, test_connection
from .services import supabase_service as sb

router = APIRouter(prefix="/api/db", tags=["Supabase PostgreSQL"])


def _bearer_token(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=401,
            detail="Missing Authorization: Bearer <supabase_access_token> header.",
        )
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty bearer token.")
    return token


@router.get("/health")
def db_health():
    """Honest Supabase connection check. Returns HTTP 503 if unconfigured or unreachable."""
    status = test_connection()
    code = 200 if status.get("connected") else 503
    return JSONResponse(status, status_code=code)


@router.get("/departments")
def get_departments():
    try:
        return {"departments": sb.list_departments(active_only=True)}
    except SupabaseNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"Supabase error: {exc}") from exc


@router.get("/wards")
def get_wards(city: str | None = Query(default=None)):
    try:
        return {"wards": sb.list_wards(city=city)}
    except SupabaseNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"Supabase error: {exc}") from exc


@router.get("/complaints")
def get_complaints(
    authorization: str | None = Header(default=None),
    department_id: str | None = Query(default=None),
    ward_id: str | None = Query(default=None),
    status: str | None = Query(default=None),
    priority: str | None = Query(default=None),
):
    token = _bearer_token(authorization)
    try:
        items = sb.list_complaints(
            access_token=token,
            department_id=department_id,
            ward_id=ward_id,
            status=status,
            priority=priority,
        )
        return {"complaints": items}
    except SupabaseNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=502, detail=f"Supabase error: {exc}") from exc
