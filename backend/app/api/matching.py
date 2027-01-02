"""
Matching API - Get personalized job recommendations
"""

from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import and_
from pydantic import BaseModel
from typing import List, Optional, Dict
from datetime import datetime

from app.core.database import get_db
from app.api.auth import get_current_user
from app.models.user import User
from app.models.job import Job, JobMatch
from app.models.candidate import CandidateProfile
from app.services.matching.engine import MatchingEngine

router = APIRouter()


class JobMatchResponse(BaseModel):
    id: int
    job_id: int
    match_score: float
    skill_match_score: float
    academic_match_score: float
    preference_match_score: float
    match_details: Dict
    seen: bool
    swiped: Optional[str]
    
    # Job details (nested)
    job: Dict
    
    class Config:
        from_attributes = True


@router.get("/feed", response_model=List[JobMatchResponse])
def get_match_feed(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=50),
    min_score: float = Query(0, ge=0, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Get personalized job feed (swipe cards)
    Returns jobs ranked by match score
    """
    
    # Check if profile exists
    profile = db.query(CandidateProfile).filter(
        CandidateProfile.user_id == current_user.id
    ).first()
    
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please complete your profile first"
        )
    
    # Get unseen matches
    matches = db.query(JobMatch).filter(
        and_(
            JobMatch.user_id == current_user.id,
            JobMatch.seen == False,
            JobMatch.match_score >= min_score
        )
    ).order_by(JobMatch.match_score.desc()).offset(skip).limit(limit).all()
    
    # If no matches exist, generate new matches
    if not matches:
        matches = generate_matches_for_user(current_user.id, db)
        matches = matches[:limit]
    
    # Enrich with job data
    response = []
    for match in matches:
        job = db.query(Job).filter(Job.id == match.job_id).first()
        
        if job:
            response.append({
                "id": match.id,
                "job_id": match.job_id,
                "match_score": match.match_score,
                "skill_match_score": match.skill_match_score,
                "academic_match_score": match.academic_match_score,
                "preference_match_score": match.preference_match_score,
                "match_details": match.match_details,
                "seen": match.seen,
                "swiped": match.swiped,
                "job": {
                    "id": job.id,
                    "company_name": job.company_name,
                    "company_logo": job.company_logo,
                    "title": job.title,
                    "description": job.description,
                    "full_description": "\n\n".join(
                        text for text in (job.description, job.requirements, job.responsibilities) if text
                    ),
                    "location": job.location,
                    "work_type": job.work_type,
                    "package_min": job.package_min,
                    "package_max": job.package_max,
                    "job_type": job.job_type,
                    "required_skills": job.required_skills,
                    "preferred_skills": job.preferred_skills or [],
                    "experience_required": job.experience_required,
                    "application_url": job.application_url
                }
            })
    
    return response


@router.post("/swipe/{match_id}")
def swipe_job(
    match_id: int,
    direction: str = Query(..., regex="^(left|right)$"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Swipe on a job match
    - left: not interested
    - right: interested (proceed to application)
    """
    
    match = db.query(JobMatch).filter(
        and_(
            JobMatch.id == match_id,
            JobMatch.user_id == current_user.id
        )
    ).first()
    
    if not match:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Match not found"
        )
    
    # Update match
    match.seen = True
    match.swiped = direction
    match.swiped_at = datetime.utcnow()
    
    db.commit()
    
    return {
        "match_id": match_id,
        "direction": direction,
        "job_id": match.job_id,
        "message": "Swipe recorded successfully"
    }


@router.post("/refresh-matches")
def refresh_matches(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Regenerate job matches for current user
    Useful when profile is updated
    """
    
    # Delete old matches
    db.query(JobMatch).filter(JobMatch.user_id == current_user.id).delete()
    db.commit()
    
    # Generate new matches
    matches = generate_matches_for_user(current_user.id, db)
    
    return {
        "message": f"Generated {len(matches)} new matches",
        "count": len(matches)
    }


def generate_matches_for_user(user_id: int, db: Session) -> List[JobMatch]:
    """
    Helper function to generate job matches for a user
    """
    
    # Get user profile
    profile = db.query(CandidateProfile).filter(
        CandidateProfile.user_id == user_id
    ).first()
    
    if not profile:
        return []
    
    # Get active jobs
    active_jobs = db.query(Job).filter(Job.is_active == True).all()
    
    # Matching engine
    engine = MatchingEngine()
    
    matches = []
    
    for job in active_jobs:
        # Prepare candidate data
        candidate_data = {
            "technical_skills": profile.technical_skills or [],
            "soft_skills": profile.soft_skills or [],
            "degree": profile.degree,
            "cgpa": profile.cgpa,
            "graduation_year": profile.graduation_year,
            "preferences": profile.preferences or {}
        }
        
        # Prepare job data
        job_data = {
            "title": job.title,
            "required_skills": job.required_skills or [],
            "preferred_skills": job.preferred_skills or [],
            "location": job.location,
            "package_min": job.package_min,
            "package_max": job.package_max,
            "job_type": job.job_type
        }
        
        # Calculate match score
        overall_score, match_details = engine.calculate_match_score(candidate_data, job_data)
        
        # Only save matches above threshold
        if overall_score >= 30:  # 30% minimum match
            match = JobMatch(
                user_id=user_id,
                job_id=job.id,
                match_score=overall_score,
                skill_match_score=match_details["skill_match_score"],
                academic_match_score=match_details["academic_match_score"],
                preference_match_score=match_details["preference_match_score"],
                match_details=match_details
            )
            
            db.add(match)
            matches.append(match)
    
    db.commit()
    
    return matches
