from collections import deque
from time import monotonic

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from httpx import RequestError
from postgrest.exceptions import APIError
from .api import router
from . import communication, media  # noqa: F401
from .api_supabase import router as supabase_router

app = FastAPI(
    title="CivicConnect API",
    description="Backend API for CivicConnect – Smart Complaint Management.",
    version="0.1.0",
)


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Return a basic health status confirming the API is running."""
    return {"status": "ok", "service": "civicconnect-backend"}


# Per-process guard for local demo authentication. Apply shared limits at the edge in production.
auth_attempts = {}


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method == "POST":
        if request.headers.get("x-civic") != "1":
            return JSONResponse({"detail": "Unsupported request."}, 403)
        limit = (
            29_000_000
            if request.url.path in ("/api/reports", "/api/profile")
            or request.url.path.startswith("/api/reports/")
            else 16_384
        )
        length = request.headers.get("content-length", "")
        if not length.isdecimal():
            return JSONResponse({"detail": "Missing request size."}, 411)
        if int(length) > limit:
            return JSONResponse({"detail": "Upload too large."}, 413)
        if request.url.path in ("/api/login", "/api/register", "/api/reset"):
            now = monotonic()
            ip = request.client.host if request.client else "unknown"
            attempts = auth_attempts.setdefault(ip, deque())
            while attempts and now - attempts[0] >= 60:
                attempts.popleft()
            if len(attempts) >= 20:
                return JSONResponse({"detail": "Too many attempts. Try again in a minute."}, 429)
            attempts.append(now)
    result = await call_next(request)
    result.headers.setdefault("Cache-Control", "no-store")
    return result


@app.exception_handler(RequestError)
@app.exception_handler(APIError)
async def unavailable(request, exc):
    if getattr(exc, "code", None) in ("PGRST301", "PGRST303"):
        return JSONResponse({"detail": "Your session has expired. Please sign in again."}, 401)
    detail = "Community data is temporarily unavailable. Please retry."
    if request.method == "POST":
        detail = "Could not verify this change. Refresh before trying again."
    return JSONResponse({"detail": detail}, 503)


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse(
        {"detail": "Check the length and format of " + str(exc.errors()[0]["loc"][-1]) + "."},
        422,
    )


app.include_router(router)
app.include_router(supabase_router)
