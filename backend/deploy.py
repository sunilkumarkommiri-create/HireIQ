"""Cloud-only same-origin frontend/API entry point for the portfolio demo."""
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

# Fail closed: do not allow the cloud entry point to connect to a local database.
os.environ["HIREIQ_CLOUD"] = "1"
from main import app as api_app
from database import initialize_schema
from cloud_limits import initialize_limits, quota

DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if not (DIST / "index.html").is_file():
    raise RuntimeError("Build frontend before starting deploy:app.")

@asynccontextmanager
async def lifespan(app):
    for name, min_length in [
        ("DATABASE_URL", 1), ("JWT_SECRET", 43), ("GEMINI_API_KEY", 1),
        ("GEMINI_MODEL", 1), ("HIREIQ_INVITE_CODE", 24),
    ]:
        if len(os.getenv(name, "").strip()) < min_length:
            raise RuntimeError(f"Set {name} in the hosting environment.")
    quota("HIREIQ_GLOBAL_DAILY_LIMIT", 30, 1000)
    quota("HIREIQ_USER_DAILY_LIMIT", 5, 100)
    try:
        await run_in_threadpool(initialize_schema)
        await run_in_threadpool(initialize_limits)
    except Exception:
        raise RuntimeError("Cloud database initialization failed. Verify DATABASE_URL and database access.") from None
    yield

app = FastAPI(title="HireIQ portfolio demo", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
host = os.getenv("RENDER_EXTERNAL_HOSTNAME", "").strip()
if host:
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=[host, "localhost", "127.0.0.1"])

# Only exposed application endpoints; no public backend status or model metadata.
ALLOWED = {
    ("POST","/api/auth/login"), ("POST","/api/auth/register"), ("GET","/api/auth/me"),
    ("POST","/api/resume/extract"), ("POST","/api/resume/analyze"), ("POST","/api/interview/generate"),
    ("GET","/api/history/resumes"), ("GET","/api/history/interviews"),
}
import re
from collections import deque
_auth_attempts = deque()
_api_attempts = deque()

@app.middleware("http")
async def public_guard(request: Request, call_next):
    path = request.url.path
    method = request.method
    def reject(code, detail):
        return JSONResponse({"detail":detail}, status_code=code,
                            headers={"Cache-Control":"no-store"})
    if path.startswith("/api"):
        allowed = (method,path) in ALLOWED or (
            method == "DELETE" and re.fullmatch(r"/api/history/(resumes|interviews)/[1-9][0-9]*", path)
        )
        if not allowed:
            return reject(404, "Route not found.")
        if method == "POST":
            try:
                length = int(request.headers.get("content-length", "-1"))
            except ValueError:
                return reject(400, "Invalid content length.")
            maximum = 6 * 1024 * 1024 if path.endswith("/extract") else 300000
            if length < 0 or request.headers.get("transfer-encoding"):
                return reject(411, "Content length is required.")
            if length > maximum:
                return reject(413, "Request exceeds demo size limit.")
            origin = request.headers.get("origin")
            if origin and host and origin != "https://" + host:
                return reject(403, "Request origin not allowed.")
        # Process-local global throttles protect demo availability, not a distributed WAF.
        now = time.monotonic()
        for queue in (_api_attempts, _auth_attempts):
            while queue and now - queue[0] >= 60:
                queue.popleft()
        if len(_api_attempts) >= 120:
            return reject(429, "Demo is busy. Please retry shortly.")
        _api_attempts.append(now)
        if path in ("/api/auth/login","/api/auth/register"):
            if len(_auth_attempts) >= 12:
                return reject(429, "Too many sign-in attempts. Try again in a minute.")
            _auth_attempts.append(now)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
        "connect-src 'self'; img-src 'self' data:; object-src 'none'; "
        "base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    )
    return response

@app.get("/healthz", include_in_schema=False)
def health():
    return {"status": "ok"}

@app.get("/", include_in_schema=False)
def home():
    return FileResponse(DIST / "index.html", media_type="text/html")

app.mount("/api", api_app)
app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")
