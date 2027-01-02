"""
Encrypted resume upload, parsing, listing, download, deletion, and truthful tailoring endpoints.
Every endpoint verifies the logged-in user and scopes all DB/file operations to current_user['id'].
"""

import asyncio
import logging
import os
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
from app.services.resume_tailoring import analyze_keywords, generate_tailored_resume
from app.services.resume_export import build_structured_docx
from app.services.resume_latex import ResumeLatexError, compile_resume_pdf
from app.services.resume_structure import (
    extract_resume_structure_with_gemini,
    extract_resume_text,
    parse_resume_structure,
    resume_structure_text,
    run_gemini_with_retry_async,
    tailor_verified_structure,
    validate_resume_extraction,
    validate_structure_preservation,
)
from app.core.env_loader import load_backend_env

resumes_router = APIRouter()
logger = logging.getLogger(__name__)
BASE_RESUME_MAX_BYTES = 5 * 1024 * 1024


def _gemini_extraction_failure_message(exc: Exception) -> str:
    status_code = getattr(exc, "code", None)
    if status_code == 429:
        return "Gemini is rate limited right now. Your local extraction is available; try again shortly."
    if status_code == 503:
        return "Gemini is temporarily overloaded. Your local extraction is available; try again shortly."
    if status_code in (408, 504):
        return "Gemini PDF verification timed out. Your local extraction is available; retry verification."
    if status_code in (401, 403):
        return "Gemini rejected the configured API key. Check GEMINI_API_KEY in backend/.env."
    if status_code:
        return f"Gemini verification failed (HTTP {status_code}). Your local extraction is available for review."
    if isinstance(exc, (TimeoutError, asyncio.TimeoutError)):
        return "Gemini verification timed out. Your local extraction is available; try again shortly."
    return "Gemini could not verify this PDF. Your local extraction is available for review."


class TailorJobRequest(BaseModel):
    company_name: str
    title: str
    required_skills: List[str] = []
    preferred_skills: List[str] = []
    description: str = ""
    full_description: str = ""
    recruiter_email: Optional[str] = None
    application_url: Optional[str] = None


class GenerateTailoredResumeRequest(TailorJobRequest):
    confirmed_keywords: List[str] = []
    consent: bool = False
    verified_structure: Optional[Dict[str, Any]] = None


class AnalyzeResumeRequest(TailorJobRequest):
    consent: bool = False


class AcceptedResumeRequest(BaseModel):
    plain_text: Optional[str] = None
    confirmed_keywords: List[str] = []
    structure: Optional[Dict[str, Any]] = None
    source_structure: Optional[Dict[str, Any]] = None
    target_job: Optional[Dict[str, str]] = None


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


@resumes_router.get("/resume/base")
def get_base_resume(current_user: Dict[str, Any] = Depends(get_current_user)):
    item = get_repository().get_active_resume(current_user["id"])
    if not item:
        return {"resume": None}
    return {"resume": {key: item.get(key) for key in ("id", "file_name", "file_type", "size_bytes", "uploaded_at")}}


@resumes_router.post("/resume/base", status_code=status.HTTP_201_CREATED)
async def upload_base_resume(
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    raw_bytes = await file.read(BASE_RESUME_MAX_BYTES + 1)
    if len(raw_bytes) > BASE_RESUME_MAX_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Base resume must be 5 MB or smaller.")
    try:
        ext = validate_resume_bytes(file.filename or "", file.content_type or "", raw_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    parser = ResumeParser()
    parsed = parser.parse_bytes(raw_bytes, ext)
    if not (parsed.get("raw_text") or "").strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Could not extract readable text from this resume.")
    name = sanitize_display_filename(file.filename or f"base_resume.{ext}", ext)
    storage_key = save_encrypted_resume(current_user["id"], raw_bytes, ext)
    return get_repository().create_resume(
        user_id=current_user["id"], storage_key=storage_key, file_name=name, file_type=ext,
        size_bytes=len(raw_bytes), parsed_data=parsed, ats_score=ATSOptimizer().calculate_ats_score(parsed),
    )


def _base_context(user_id: int):
    repo = get_repository()
    active = repo.get_active_resume(user_id)
    if not active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Upload a base resume first.")
    if active.get("size_bytes", 0) > BASE_RESUME_MAX_BYTES:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Replace this resume with a base resume of 5 MB or smaller.")
    return repo, active, repo.get_profile(user_id), active.get("parsed_data") or {}


@resumes_router.post("/resume/tailor/analyze")
async def analyze_resume_for_job(
    job: AnalyzeResumeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    repo, active, _, parsed = _base_context(current_user["id"])
    record = repo.get_resume_with_storage_key(current_user["id"], active["id"])
    raw_bytes = read_decrypted_resume(record["storage_key"]) if record else b""
    load_backend_env()
    gemini_available = bool(os.environ.get("GEMINI_API_KEY", "").strip())
    raw_text = ""
    parse_error = None
    structured = None
    try:
        raw_text = extract_resume_text(raw_bytes, active["file_type"])
        if not raw_text or len(raw_text.strip()) < 50:
            raise ValueError("Could not extract meaningful text from resume. The file may be a scanned image or corrupted. Please upload a text-based PDF or DOCX file.")
        structured = parse_resume_structure(raw_bytes, active["file_type"])
        if not structured or not structured.get("sections"):
            raise ValueError("Could not identify resume sections. Please ensure your resume has clear section headers like 'Experience', 'Education', 'Skills', etc.")
        parse_status = "manual_review"
        if active["file_type"] == "pdf" and gemini_available and job.consent:
            try:
                structured = await run_gemini_with_retry_async(extract_resume_structure_with_gemini, raw_bytes)
                errors = validate_resume_extraction(structured, raw_text)
                parse_status = "verified" if not errors else "manual_review"
                if errors:
                    parse_error = "Gemini extraction needs review: " + " ".join(errors)
            except Exception as exc:
                status_code = getattr(exc, "code", None)
                logger.warning(
                    "Gemini resume verification failed (error_type=%s, status=%s)",
                    type(exc).__name__, status_code,
                )
                parse_error = _gemini_extraction_failure_message(exc)
                errors = validate_resume_extraction(structured, raw_text)
        else:
            errors = validate_resume_extraction(structured, raw_text)
            if active["file_type"] == "pdf" and gemini_available and not job.consent:
                parse_status = "consent_required"
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Resume analysis failed: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to analyze resume: {str(exc)}"
        ) from exc
    
    # Ensure we have a valid structured resume
    if not structured or not isinstance(structured, dict):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Resume structure extraction failed. Please upload a different format or contact support."
        )
    
    return {
        "base_resume": {key: active.get(key) for key in ("id", "file_name", "file_type", "size_bytes", "uploaded_at")},
        "original_text": resume_structure_text(structured),
        "raw_extracted_text": raw_text,
        "structured_resume": structured,
        "structure_status": parse_status,
        "structure_errors": errors,
        "parse_error": parse_error,
        "gemini_available": gemini_available and active["file_type"] == "pdf",
        **analyze_keywords(parsed, job.model_dump()),
    }


@resumes_router.post("/resume/tailor/generate")
async def generate_resume_for_job(
    request: GenerateTailoredResumeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    repo, active, profile, parsed = _base_context(current_user["id"])
    try:
        verified = request.verified_structure
        if verified is None:
            record = repo.get_resume_with_storage_key(current_user["id"], active["id"])
            verified = parse_resume_structure(read_decrypted_resume(record["storage_key"]), active["file_type"])
        record = repo.get_resume_with_storage_key(current_user["id"], active["id"])
        source_bytes = read_decrypted_resume(record["storage_key"]) if record else b""
        source_text = extract_resume_text(source_bytes, active["file_type"])
        extraction_errors = validate_resume_extraction(verified, source_text)
        if extraction_errors:
            raise ValueError("Review the extracted structure before generating: " + " ".join(extraction_errors))
        result = await tailor_verified_structure(current_user["id"], verified, request.model_dump(), profile, request.consent)
        result["original_text"] = resume_structure_text(result["original_structure"])
        result["tailored_text"] = resume_structure_text(result["tailored_structure"])
        return result
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@resumes_router.post("/resume/tailor/accept", status_code=status.HTTP_201_CREATED)
def accept_tailored_resume(
    request: AcceptedResumeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    _, active, profile, parsed = _base_context(current_user["id"])
    profile = profile or {}
    try:
        if request.structure is None or request.source_structure is None:
            raise ValueError("A user-verified structured resume is required before export.")
        validate_structure_preservation(request.source_structure, request.structure)
        pdf_bytes = compile_resume_pdf(request.structure)
        parsed_pdf = {
            "raw_text": resume_structure_text(request.structure),
            "skills": [
                item["right"]
                for section in request.structure["sections"]
                if section["title"] == "TECHNICAL SKILLS"
                for item in section["items"]
                if item.get("kind") == "row" and item.get("right")
            ],
            "target_job": {
                "company_name": str((request.target_job or {}).get("company_name") or "").strip()[:200],
                "title": str((request.target_job or {}).get("title") or "").strip()[:200],
            },
        }
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ResumeLatexError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    company = str(profile.get("full_name") or "tailored_resume")
    filename = sanitize_display_filename(f"{company}_tailored.pdf", "pdf")
    stored = save_encrypted_resume(current_user["id"], pdf_bytes, "pdf")
    try:
        resume = get_repository().create_resume(
            user_id=current_user["id"], storage_key=stored, file_name=filename, file_type="pdf",
            size_bytes=len(pdf_bytes), parsed_data=parsed_pdf,
            ats_score=ATSOptimizer().calculate_ats_score(parsed_pdf), make_active=False,
        )
    except Exception:
        delete_encrypted_file(stored)
        raise
    return {"accepted": True, "resume": resume, "base_resume_id": active["id"]}


@resumes_router.post("/resume/tailor/export/docx")
def export_tailored_docx(
    request: AcceptedResumeRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    _, _, profile, parsed = _base_context(current_user["id"])
    try:
        if request.structure is None or request.source_structure is None:
            raise ValueError("A user-verified structured resume is required before export.")
        validate_structure_preservation(request.source_structure, request.structure)
        content = build_structured_docx(request.structure)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": 'attachment; filename="tailored_resume.docx"', "X-Content-Type-Options": "nosniff"},
    )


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
