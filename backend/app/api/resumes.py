"""
Encrypted resume upload, parsing, listing, download, deletion, and truthful tailoring endpoints.
Every endpoint verifies the logged-in user and scopes all DB/file operations to current_user['id'].
"""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from pydantic import BaseModel

from app.db.repository import get_repository
from app.services.auth_service import get_current_user
from app.services.resume.ats_optimizer import ATSOptimizer
from app.services.resume.parser import ResumeParser
from app.services.resume_storage import (
    delete_encrypted_file,
    read_decrypted_resume,
    sanitize_display_filename,
    save_encrypted_resume,
    validate_resume_bytes,
)
from app.services.tailoring import build_truthful_tailored_resume

resumes_router = APIRouter()


class TailorJobRequest(BaseModel):
    company_name: str
    title: str
    required_skills: List[str] = []
    preferred_skills: List[str] = []
    description: str = ""
    full_description: str = ""
    recruiter_email: Optional[str] = None
    application_url: Optional[str] = None


@resumes_router.post("/resume/upload", status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    raw_bytes = await file.read()
    try:
        ext = validate_resume_bytes(file.filename or "", file.content_type or "", raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    display_name = sanitize_display_filename(file.filename or f"resume.{ext}", ext)

    parser = ResumeParser()
    parsed = parser.parse_bytes(raw_bytes, ext)
    ats_score = ATSOptimizer().calculate_ats_score(parsed)

    # Encrypt bytes at rest before writing to disk
    storage_key = save_encrypted_resume(current_user["id"], raw_bytes, ext)

    saved = get_repository().create_resume(
        user_id=current_user["id"],
        storage_key=storage_key,
        file_name=display_name,
        file_type=ext,
        size_bytes=len(raw_bytes),
        parsed_data=parsed,
        ats_score=ats_score,
    )
    return saved


@resumes_router.get("/resume")
def list_resumes(current_user: Dict[str, Any] = Depends(get_current_user)):
    return get_repository().list_resumes(current_user["id"])


@resumes_router.get("/resume/{resume_id}/download")
def download_resume(
    resume_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    record = get_repository().get_resume_with_storage_key(current_user["id"], resume_id)
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    try:
        raw_bytes = read_decrypted_resume(record["storage_key"])
    except FileNotFoundError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume file missing.")

    media_type = (
        "application/pdf"
        if record["file_type"] == "pdf"
        else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    return Response(
        content=raw_bytes,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{record["file_name"]}"',
            "X-Content-Type-Options": "nosniff",
        },
    )


@resumes_router.delete("/resume/{resume_id}")
def delete_resume(
    resume_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    storage_key = get_repository().delete_resume(current_user["id"], resume_id)
    if not storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    delete_encrypted_file(storage_key)
    return {"deleted": True, "id": resume_id}


@resumes_router.post("/resume/tailor")
def tailor_resume(
    job: TailorJobRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    """
    Generate a truthful tailored resume + editable email/LinkedIn drafts.
    Requires an uploaded resume; otherwise returns has_resume=False (no tailoring fabricated).
    """
    repo = get_repository()
    active_resume = repo.get_active_resume(current_user["id"])
    if not active_resume:
        return {
            "has_resume": False,
            "message": "Upload a PDF or DOCX resume in Profile to unlock tailored resumes.",
        }

    profile = repo.get_profile(current_user["id"])
    parsed = active_resume.get("parsed_data") or {}
    return build_truthful_tailored_resume(profile, parsed, job.model_dump())
