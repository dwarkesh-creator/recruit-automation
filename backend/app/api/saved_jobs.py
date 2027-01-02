"""
Saved jobs & swipe history endpoints (Phase 1 & 2).
Strictly scoped to the authenticated user. Nothing is ever auto-applied or auto-sent.
"""

from datetime import date
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from app.db.repository import get_repository
from app.services.auth_service import get_current_user
from app.services.tailoring import extract_recruiter_contact_from_post
from app.services.recruiter_lookup import COMPANY_DOMAINS, find_recruiter_contacts, is_cached_contact_result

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
    status: Literal['saved', 'applied', 'shortlisted', 'interview', 'offer', 'rejected']


class ApplicationDatesUpdate(BaseModel):
    deadline_at: Optional[date]
    oa_at: Optional[date]
    interview_at: Optional[date]


class SwipeRequest(BaseModel):
    job_key: str
    external_id: str
    action: str


class RecruiterLookupRequest(BaseModel):
    company_name: str
    application_url: str


class ConfirmRecruiterContactRequest(BaseModel):
    job_key: str
    external_id: str
    company_name: str
    job_title: str
    application_url: str
    email: str
    label: str
    source_url: Optional[str] = None
    fetched_at: Optional[str] = None
    manually_entered: bool = False


@saved_jobs_router.get("/saved-jobs")
def list_saved_jobs(current_user: Dict[str, Any] = Depends(get_current_user)):
    return get_repository().list_saved_jobs(current_user["id"])


@saved_jobs_router.post("/recruiter-contacts/find")
async def find_recruiter_contact(
    payload: RecruiterLookupRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    # Authentication is required; network requests happen only on this explicit POST.
    try:
        return await find_recruiter_contacts(payload.company_name, payload.application_url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Company pages could not be checked safely.") from exc


@saved_jobs_router.post("/recruiter-contacts/confirm", status_code=status.HTTP_201_CREATED)
def confirm_recruiter_contact(
    payload: ConfirmRecruiterContactRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    import re
    from datetime import datetime, timezone

    if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", payload.email):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Enter a valid email address.")
    if not payload.manually_entered:
        domain = COMPANY_DOMAINS.get(payload.company_name)
        if not domain or not payload.source_url or not payload.fetched_at:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verified source details are required.")
        from urllib.parse import urlparse
        host = (urlparse(payload.source_url).hostname or "").lower()
        if host != domain and not host.endswith("." + domain):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Source must be on the company website.")
        if payload.label not in {"recruiting inbox", "named person"}:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contact label is invalid.")
        if not is_cached_contact_result(
            payload.company_name, payload.application_url, payload.email, payload.source_url, payload.fetched_at
        ):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Confirm a contact returned by the latest lookup.")
    contact = {
        "email": payload.email,
        "label": payload.label if not payload.manually_entered else "manually entered",
        "source": "added_by_you" if payload.manually_entered else "company_public_page",
        "source_url": payload.source_url if not payload.manually_entered else None,
        "fetched_at": payload.fetched_at if not payload.manually_entered else datetime.now(timezone.utc).isoformat(),
    }
    existing = next(
        (row for row in get_repository().list_saved_jobs(current_user["id"]) if row.get("job_key") == payload.job_key),
        None,
    )
    item = {
        "job_key": payload.job_key,
        "external_id": payload.external_id,
        "company_name": payload.company_name,
        "job_title": payload.job_title,
        "application_url": payload.application_url,
        "source": "live",
        "recruiter_contact": contact,
    }
    if existing:
        item.update({
            "external_id": existing.get("external_id") or payload.external_id,
            "company_name": existing.get("company_name") or payload.company_name,
            "job_title": existing.get("job_title") or payload.job_title,
            "location": existing.get("location"),
            "work_type": existing.get("work_type"),
            "package_text": existing.get("package_text"),
            "application_url": existing.get("application_url") or payload.application_url,
            "source": existing.get("source") or "live",
            "required_skills": existing.get("required_skills") or [],
            "description_excerpt": existing.get("description_excerpt"),
            "match_score": existing.get("match_score"),
        })
    return get_repository().upsert_saved_job(current_user["id"], item)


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


@saved_jobs_router.patch("/saved-jobs/{saved_id}/dates")
def update_saved_dates(
    saved_id: int,
    payload: ApplicationDatesUpdate,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    dates = {key: value.isoformat() if value else None for key, value in payload.model_dump().items()}
    updated = get_repository().update_saved_job_dates(current_user["id"], saved_id, dates)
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
