"""
Saved jobs & swipe history endpoints (Phase 1 & 2).
Strictly scoped to the authenticated user. Nothing is ever auto-applied or auto-sent.
"""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.db.repository import get_repository
from app.services.auth_service import get_current_user
from app.services.tailoring import extract_recruiter_contact_from_post

saved_jobs_router = APIRouter()


class SaveJobRequest(BaseModel):
    job_key: str
    external_id: str
    company_name: str
    job_title: str
    location: Optional[str] = None
    work_type: Optional[str] = None
    package_text: Optional[str] = None
    application_url: str
    source: str = "live"
    required_skills: List[str] = []
    description_excerpt: Optional[str] = None
    full_description: Optional[str] = None
    recruiter_email: Optional[str] = None
    match_score: Optional[float] = None


class StatusUpdateRequest(BaseModel):
    status: str


class SwipeRequest(BaseModel):
    job_key: str
    external_id: str
    action: str


@saved_jobs_router.get("/saved-jobs")
def list_saved_jobs(current_user: Dict[str, Any] = Depends(get_current_user)):
    return get_repository().list_saved_jobs(current_user["id"])


@saved_jobs_router.post("/saved-jobs", status_code=status.HTTP_201_CREATED)
def save_job(
    payload: SaveJobRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    if not payload.application_url.startswith(("http://", "https://")):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid official job URL is required.",
        )
    # Extract recruiter contact strictly from the job post itself (never guess/scrape)
    contact = extract_recruiter_contact_from_post(
        payload.full_description or payload.description_excerpt or "",
        payload.recruiter_email,
    )
    item = payload.model_dump()
    item["recruiter_contact"] = contact
    return get_repository().upsert_saved_job(current_user["id"], item)


@saved_jobs_router.patch("/saved-jobs/{saved_id}")
def update_saved_status(
    saved_id: int,
    payload: StatusUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    updated = get_repository().update_saved_job_status(current_user["id"], saved_id, payload.status)
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved job not found.")
    return updated


@saved_jobs_router.delete("/saved-jobs/{saved_id}")
def delete_saved_job(
    saved_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    removed = get_repository().delete_saved_job(current_user["id"], saved_id)
    if not removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved job not found.")
    return {"deleted": True, "id": saved_id}


@saved_jobs_router.delete("/saved-jobs/by-key/{job_key:path}")
def delete_saved_by_key(
    job_key: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    get_repository().delete_saved_job_by_key(current_user["id"], job_key)
    return {"deleted": True}


@saved_jobs_router.get("/swipes")
def list_swipes(current_user: Dict[str, Any] = Depends(get_current_user)):
    return get_repository().list_swipes(current_user["id"])


@saved_jobs_router.post("/swipes", status_code=status.HTTP_201_CREATED)
def record_swipe(
    payload: SwipeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    get_repository().record_swipe(
        current_user["id"],
        payload.job_key,
        payload.external_id,
        payload.action,
    )
    return {"saved": True}


@saved_jobs_router.delete("/swipes/by-key/{job_key:path}")
def undo_swipe(
    job_key: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    get_repository().delete_swipe(current_user["id"], job_key)
    return {"deleted": True}
