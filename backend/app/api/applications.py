"""
Applications API - Apply to jobs and track applications
"""

from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.api.auth import get_current_user
from app.models.user import User
from app.models.job import Job
from app.models.candidate import Resume
from app.models.application import Application, ApplicationTracking
from app.services.application.applicator import JobApplicator
from app.services.email.recruiter_email import RecruiterEmailService

router = APIRouter()


class ApplicationCreate(BaseModel):
    job_id: int
    send_email: bool = False
    custom_message: Optional[str] = None


class ApplicationResponse(BaseModel):
    id: int
    job_id: int
    status: str
    email_sent: bool
    portal_applied: bool
    applied_at: datetime
    
    class Config:
        from_attributes = True


@router.post("/apply", response_model=ApplicationResponse, status_code=status.HTTP_201_CREATED)
def apply_to_job(
    application_data: ApplicationCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Apply to a job
    - Pre-fills application form (user must submit manually)
    - Optionally sends email to recruiter
    """
    
    # Check if job exists
    job = db.query(Job).filter(Job.id == application_data.job_id).first()
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job not found"
        )
    
    # Check if already applied
    existing_application = db.query(Application).filter(
        Application.user_id == current_user.id,
        Application.job_id == application_data.job_id
    ).first()
    
    if existing_application:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already applied to this job"
        )
    
    # Get active resume
    resume = db.query(Resume).filter(
        Resume.user_id == current_user.id,
        Resume.is_active == True
    ).first()
    
    if not resume:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please upload a resume first"
        )
    
    # Create application record
    application = Application(
        user_id=current_user.id,
        job_id=application_data.job_id,
        status="pending",
        resume_version=resume.file_path
    )
    
    db.add(application)
    db.commit()
    db.refresh(application)
    
    # Send email if requested
    if application_data.send_email:
        email_service = RecruiterEmailService()
        
        # Get recruiter email
        recruiter_email = job.recruiter_email or email_service.extract_recruiter_email({
            "company_name": job.company_name,
            "recruiter_email": job.recruiter_email
        })
        
        if recruiter_email:
            candidate_data = {
                "full_name": current_user.full_name,
                "email": current_user.email,
                "phone": current_user.phone
            }
            
            job_data = {
                "title": job.title,
                "company_name": job.company_name
            }
            
            # Send email in background
            background_tasks.add_task(
                send_recruiter_email,
                email_service,
                recruiter_email,
                candidate_data,
                job_data,
                resume.file_path,
                application_data.custom_message,
                application.id,
                db
            )
    
    # TODO: Trigger browser automation for form filling
    # This would open a browser window for the user to review and submit
    
    return application


@router.get("/", response_model=List[ApplicationResponse])
def get_my_applications(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get all applications for current user"""
    
    applications = db.query(Application).filter(
        Application.user_id == current_user.id
    ).order_by(Application.applied_at.desc()).all()
    
    return applications


@router.get("/{application_id}")
def get_application_details(
    application_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get detailed application info with job details"""
    
    application = db.query(Application).filter(
        Application.id == application_id,
        Application.user_id == current_user.id
    ).first()
    
    if not application:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Application not found"
        )
    
    job = db.query(Job).filter(Job.id == application.job_id).first()
    
    # Get tracking history
    tracking = db.query(ApplicationTracking).filter(
        ApplicationTracking.application_id == application_id
    ).order_by(ApplicationTracking.updated_at.desc()).all()
    
    return {
        "id": application.id,
        "status": application.status,
        "applied_at": application.applied_at,
        "email_sent": application.email_sent,
        "portal_applied": application.portal_applied,
        "job": {
            "id": job.id,
            "title": job.title,
            "company_name": job.company_name,
            "location": job.location,
            "package_min": job.package_min,
            "package_max": job.package_max
        },
        "tracking_history": [
            {
                "status": t.status,
                "notes": t.notes,
                "updated_at": t.updated_at
            }
            for t in tracking
        ]
    }


@router.patch("/{application_id}/status")
def update_application_status(
    application_id: int,
    status_update: str,
    notes: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Update application status (e.g., shortlisted, rejected, interview_scheduled)"""
    
    application = db.query(Application).filter(
        Application.id == application_id,
        Application.user_id == current_user.id
    ).first()
    
    if not application:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Application not found"
        )
    
    # Update status
    application.status = status_update
    application.last_status_update = datetime.utcnow()
    
    # Add tracking entry
    tracking = ApplicationTracking(
        application_id=application_id,
        status=status_update,
        notes=notes
    )
    
    db.add(tracking)
    db.commit()
    
    return {"message": "Application status updated", "new_status": status_update}


def send_recruiter_email(
    email_service: RecruiterEmailService,
    recruiter_email: str,
    candidate_data: dict,
    job_data: dict,
    resume_path: str,
    custom_message: Optional[str],
    application_id: int,
    db: Session
):
    """Background task to send email to recruiter"""
    
    result = email_service.send_application_email(
        recruiter_email=recruiter_email,
        candidate=candidate_data,
        job=job_data,
        resume_path=resume_path,
        custom_message=custom_message
    )
    
    # Update application record
    application = db.query(Application).filter(Application.id == application_id).first()
    if application:
        application.email_sent = result["status"] == "success"
        application.email_sent_at = datetime.utcnow()
        application.recruiter_email = recruiter_email
        db.commit()

# Add bulk application status update
# TODO: Batch update statuses
