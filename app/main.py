"""
IRA — AI Interview Coach: FastAPI application factory.

Assembles all routers, mounts static files, and runs DB table creation on
startup.  Swagger docs are available at /docs.
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.auth.router import router as auth_router
from app.config import settings
from app.database import create_tables
from app.interview.router import router as interview_router


@asynccontextmanager
async def lifespan(application: FastAPI):
    """Startup / shutdown events."""
    # Create database tables if they don't exist yet
    await create_tables()
    yield


app = FastAPI(
    title="IRA — AI Interview Coach",
    description=(
        "Backend for the IRA interview coach. Provides user authentication "
        "(register, login, JWT tokens) and a Gemini AI proxy for mock interviews."
    ),
    version="2.0.0",
    lifespan=lifespan,
)

# ── CORS — allow the React dev server to call the API ─────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_URL],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ──────────────────────────────────────────────────────────────
app.include_router(auth_router)
app.include_router(interview_router)

# ── Static files — must be LAST so /api/* routes match first ─────────────
app.mount("/", StaticFiles(directory="public", html=True), name="frontend")
