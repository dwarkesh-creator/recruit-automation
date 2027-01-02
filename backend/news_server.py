"""
Lightweight FastAPI Server Launcher for RecruitOS.
Mounts modular routers for:
- Live Tech News (/api/v1/news)
- Phase 1 Auth, Profile & Data Deletion (/api/v1/auth, /api/v1/candidates, /api/v1/account)
- Phase 1 Encrypted Resume Storage & Parsing (/api/v1/candidates/resume*)
- Phase 2 Saved Jobs & Swipe Persistence (/api/v1/saved-jobs, /api/v1/swipes)
"""

import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.env_loader import load_backend_env, get_required_env
from app.api.news import router as news_router
from app.api.india_jobs import india_jobs_router, periodic_job_refresh
from app.api.users import auth_router, profile_router, account_router
from app.api.resumes import resumes_router
from app.api.saved_jobs import saved_jobs_router
from app.api.gmail import gmail_router

load_backend_env()
# Fail fast if required encryption / auth secrets are missing from backend/.env
get_required_env("RESUME_ENCRYPTION_KEY")
get_required_env("AUTH_SECRET_KEY")

@asynccontextmanager
async def lifespan(_app: FastAPI):
    refresh_task = asyncio.create_task(periodic_job_refresh())
    try:
        yield
    finally:
        refresh_task.cancel()
        try:
            await refresh_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="RecruitOS API (Phase 1 & 2 + Live News)",
    version="1.2.0",
    description="Modular SQLite + Fernet encrypted local API for RecruitOS Phase 1 & 2.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(news_router, prefix="/api/v1/news", tags=["Tech News"])
app.include_router(india_jobs_router, prefix="/api/v1/jobs", tags=["India Jobs"])
app.include_router(auth_router, prefix="/api/v1/auth", tags=["Auth"])
app.include_router(profile_router, prefix="/api/v1/candidates", tags=["Profile"])
app.include_router(resumes_router, prefix="/api/v1/candidates", tags=["Resumes"])
app.include_router(account_router, prefix="/api/v1/account", tags=["Account Data"])
app.include_router(saved_jobs_router, prefix="/api/v1", tags=["Saved Jobs & Swipes"])
app.include_router(gmail_router, prefix="/api/v1", tags=["Gmail Email"])


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "recruitos-phase12"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
