"""
Candidate Profile & Resume Management API
"""

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional, Dict
import os
import shutil
from datetime import datetime

from app.core.database import get_db
from app.core.config import settings
from app.api.auth import get_current_user
from app.models.user import User
from app.models.candidate import CandidateProfile, Resume
from app.services.resume.parser import ResumeParser
from app.services.resume.ats_optimizer import ATSOptimizer

router = APIRouter()


class ProfileCreate(BaseModel):
    degree: Optional[str] = None
    specialization: Optional[str] = None
    institution: Optional[str] = None
    cgpa: Optional[float] = None
    graduation_year: Optional[int] = None
    technical_skills: List[str] = []
    soft_skills: List[str] = []
    preferences: Dict = {}
    bio: Optional[str] = None
    linkedin_url: Optional[str] = None
    github_url: Optional[str] = None
    portfolio_url: Optional[str] = None


class ProfileResponse(BaseModel):
    id: int
    user_id: int
    degree: Optional[str]
    specialization: Optional[str]
    institution: Optional[str]
    cgpa: Optional[float]
    graduation_year: Optional[int]
    technical_skills: List[str]
    soft_skills: List[str]
    preferences: Dict
    
    class Config:
        from_attributes = True


class ResumeResponse(BaseModel):
    id: int
    file_name: str
    file_type: str
    ats_score: float
    parsed_data: Optional[Dict]
    is_active: bool
    uploaded_at: datetime
    
    class Config:
        from_attributes = True


@router.post("/profile", response_model=ProfileResponse, status_code=status.HTTP_201_CREATED)
def create_or_update_profile(
    profile_data: ProfileCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Create or update candidate profile"""
    
    # Check if profile exists
    existing_profile = db.query(CandidateProfile).filter(
        CandidateProfile.user_id == current_user.id
    ).first()
    
    if existing_profile:
        # Update existing profile
        for key, value in profile_data.dict().items():
            setattr(existing_profile, key, value)
        db.commit()
        db.refresh(existing_profile)
        return existing_profile
    else:
        # Create new profile
        new_profile = CandidateProfile(
            user_id=current_user.id,
            **profile_data.dict()
        )
        db.add(new_profile)
        db.commit()
        db.refresh(new_profile)
        return new_profile


@router.get("/profile", response_model=ProfileResponse)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get current user's profile"""
    
    profile = db.query(CandidateProfile).filter(
        CandidateProfile.user_id == current_user.id
    ).first()
    
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Profile not found. Please create a profile first."
        )
    
    return profile


@router.post("/resume/upload", response_model=ResumeResponse, status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Upload and parse resume"""
    
    # Validate file type
    allowed_types = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"]
    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only PDF and DOCX files are allowed"
        )
    
    # Create upload directory if not exists
    upload_dir = os.path.join(settings.UPLOAD_DIR, str(current_user.id))
    os.makedirs(upload_dir, exist_ok=True)
    
    # Save file
    file_extension = "pdf" if file.content_type == "application/pdf" else "docx"
    file_name = f"resume_{current_user.id}_{datetime.now().timestamp()}.{file_extension}"
    file_path = os.path.join(upload_dir, file_name)
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Parse resume
    parser = ResumeParser()
    parsed_data = parser.parse_resume(file_path, file_extension)
    
    # Calculate ATS score
    optimizer = ATSOptimizer()
    ats_score = optimizer.calculate_ats_score(parsed_data)
    
    # Save to database
    new_resume = Resume(
        user_id=current_user.id,
        file_path=file_path,
        file_name=file.filename,
        file_type=file_extension,
        parsed_data=parsed_data,
        ats_score=ats_score,
        is_active=True
    )
    
    # Deactivate other resumes
    db.query(Resume).filter(Resume.user_id == current_user.id).update({"is_active": False})
    
    db.add(new_resume)
    db.commit()
    db.refresh(new_resume)
    
    return new_resume


@router.get("/resume", response_model=List[ResumeResponse])
def get_resumes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get all resumes for current user"""
    
    resumes = db.query(Resume).filter(Resume.user_id == current_user.id).all()
    return resumes


@router.get("/resume/{resume_id}/ats-suggestions")
def get_ats_suggestions(
    resume_id: int,
    job_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get ATS optimization suggestions for a resume"""
    
    resume = db.query(Resume).filter(
        Resume.id == resume_id,
        Resume.user_id == current_user.id
    ).first()
    
    if not resume:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume not found"
        )
    
    optimizer = ATSOptimizer()
    
    # If job_id provided, give job-specific suggestions
    if job_id:
        from app.models.job import Job
        job = db.query(Job).filter(Job.id == job_id).first()
        
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job not found"
            )
        
        job_dict = {
            "title": job.title,
            "required_skills": job.required_skills,
            "preferred_skills": job.preferred_skills
        }
        
        suggestions = optimizer.suggest_improvements(resume.parsed_data, job_dict)
        ats_score = optimizer.calculate_ats_score(resume.parsed_data, job_dict)
    else:
        suggestions = optimizer.suggest_improvements(resume.parsed_data, {})
        ats_score = resume.ats_score
    
    return {
        "resume_id": resume_id,
        "current_ats_score": ats_score,
        "suggestions": suggestions
    }

# Add profile picture upload
# TODO: Handle image uploads
