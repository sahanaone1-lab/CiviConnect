from fastapi import FastAPI

app = FastAPI(
    title="CivicConnect API",
    description="Backend API for CivicConnect – Smart Complaint Management.",
    version="0.1.0",
)


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Return a basic health status confirming the API is running."""
    return {"status": "ok", "service": "civicconnect-backend"}
