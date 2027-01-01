from collections import deque
from time import monotonic

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from httpx import RequestError
from postgrest.exceptions import APIError
from starlette.types import ASGIApp, Receive, Scope, Send

from .core.config import allowed_origins, validate_production
from .api import router
from . import communication, media  # noqa: F401
from .api_supabase import router as supabase_router

validate_production()
origins = allowed_origins()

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


class LimitPostBody:
    """Keep size limits when a reverse proxy forwards a chunked POST."""

    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope, receive, send)
        path = scope["path"]
        media = path in ("/api/reports", "/api/profile") or path.startswith("/api/reports/")
        remaining = 29_000_000 if media else 16_384
        length = Request(scope).headers.get("content-length")
        if length is not None and (not length.isdecimal() or len(length) > 12 or int(length) > remaining):
            return await JSONResponse({"detail": "Invalid request size."}, 413)(scope, receive, send)

        async def bounded_receive():
            nonlocal remaining
            message = await receive()
            remaining -= len(message.get("body", b""))
            if remaining < 0:
                raise HTTPException(413, "Upload too large.")
            return message

        await self.app(scope, bounded_receive, send)


app.add_middleware(LimitPostBody)


@app.middleware("http")
async def protect(request: Request, call_next):
    if request.method == "POST":
        origin = request.headers.get("origin")
        if origin is not None and origin not in origins:
            return JSONResponse({"detail": "Untrusted origin."}, 403)
        if request.headers.get("x-civic") != "1":
            return JSONResponse({"detail": "Unsupported request."}, 403)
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
    result.headers["Vercel-CDN-Cache-Control"] = "no-store"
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


app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Civic", "Authorization"],
)

app.include_router(router)
app.include_router(supabase_router)
