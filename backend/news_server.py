"""
Lightweight FastAPI Live News Server Launcher.
Runs the real `/api/v1/news/tech-india` endpoint directly using the installed
FastAPI + Uvicorn + httpx packages without requiring PostgreSQL or Redis setup.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.news import router as news_router

app = FastAPI(
    title="RecruitOS Live Tech News Server",
    version="1.0.0",
    description="Real-time RSS aggregator for Big Tech & Indian engineering hiring, layoffs, and funding news.",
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


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "live-news"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
