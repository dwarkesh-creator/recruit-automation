"""
Jobs API - Browse and search jobs
"""

from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.api.auth import get_current_user
from app.models.user import User
from app.models.job import Job

router = APIRouter()


class JobResponse(BaseModel):
    id: int
    company_name: str
    company_logo: Optional[str]
    title: str
    description: str
    location: str
    work_type: str
    package_min: Optional[int]
    package_max: Optional[int]
    job_type: str
    required_skills: List[str]
    preferred_skills: List[str]
    application_url: str
    is_active: bool
    scraped_at: datetime
    
    class Config:
        from_attributes = True


@router.get("/", response_model=List[JobResponse])
def get_jobs(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    location: Optional[str] = None,
    job_type: Optional[str] = None,
    company: Optional[str] = None,
    search: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get jobs with filters"""
    
    query = db.query(Job).filter(Job.is_active == True)
    
    # Apply filters
    if location:
        query = query.filter(Job.location.ilike(f"%{location}%"))
    
    if job_type:
        query = query.filter(Job.job_type == job_type)
    
    if company:
        query = query.filter(Job.company_name.ilike(f"%{company}%"))
    
    if search:
        query = query.filter(
            or_(
                Job.title.ilike(f"%{search}%"),
                Job.description.ilike(f"%{search}%")
            )
        )
    
    # Order by most recent
    query = query.order_by(Job.scraped_at.desc())
    
    jobs = query.offset(skip).limit(limit).all()
    return jobs


@router.get("/{job_id}", response_model=JobResponse)
def get_job(
    job_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get single job details"""
    
    job = db.query(Job).filter(Job.id == job_id).first()
    
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found"
        )
    
    return job


@router.get("/companies/list")
def get_companies(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get list of all companies with active jobs"""
    
    companies = db.query(Job.company_name).filter(Job.is_active == True).distinct().all()
    return {"companies": [c[0] for c in companies]}


@router.get("/locations/list")
def get_locations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get list of all job locations"""
    
    locations = db.query(Job.location).filter(Job.is_active == True).distinct().all()
    return {"locations": [loc[0] for loc in locations]}

# Add job filtering by salary
# TODO: Filter by min/max salary
