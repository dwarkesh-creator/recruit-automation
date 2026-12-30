from sqlalchemy import Column, Integer, String, Float, DateTime, ARRAY, JSON, Text, Boolean, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class Job(Base):
    __tablename__ = "jobs"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Company Details
    company_name = Column(String, nullable=False, index=True)
    company_logo = Column(String, nullable=True)
    
    # Job Details
    title = Column(String, nullable=False, index=True)
    description = Column(Text, nullable=False)
    requirements = Column(Text, nullable=True)
    responsibilities = Column(Text, nullable=True)
    
    # Skills Required
    required_skills = Column(ARRAY(String), default=list)
    preferred_skills = Column(ARRAY(String), default=list)
    
    # Location & Compensation
    location = Column(String, nullable=False)
    work_type = Column(String, default="On-site")  # On-site, Remote, Hybrid
    package_min = Column(Integer, nullable=True)  # In rupees/year
    package_max = Column(Integer, nullable=True)
    
    # Job Type
    job_type = Column(String, default="Full-time")  # Full-time, Internship, Contract
    experience_required = Column(String, default="Fresher")  # Fresher, 0-1 years, etc.
    
    # Application Details
    application_url = Column(String, nullable=False)  # Career portal URL
    recruiter_email = Column(String, nullable=True)
    
    # Metadata
    source = Column(String, nullable=True)  # Where scraped from
    is_active = Column(Boolean, default=True)
    scraped_at = Column(DateTime(timezone=True), server_default=func.now())
    expires_at = Column(DateTime(timezone=True), nullable=True)
    
    # Additional Info (JSON)
    extra_data = Column(JSON, default={})
    
    # Relationships
    matches = relationship("JobMatch", back_populates="job")
    applications = relationship("Application", back_populates="job")


class JobMatch(Base):
    __tablename__ = "job_matches"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False)
    
    # Matching Scores (0-100)
    match_score = Column(Float, nullable=False, index=True)
    skill_match_score = Column(Float, default=0.0)
    academic_match_score = Column(Float, default=0.0)
    preference_match_score = Column(Float, default=0.0)
    
    # Match breakdown (JSON)
    match_details = Column(JSON, default={})
    # Example: {
    #   "matched_skills": ["Python", "React"],
    #   "missing_skills": ["Docker"],
    #   "reasons": ["High skill match", "Preferred location"]
    # }
    
    # User Actions
    seen = Column(Boolean, default=False)
    swiped = Column(String, nullable=True)  # "right", "left", null
    swiped_at = Column(DateTime(timezone=True), nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    user = relationship("User", back_populates="job_matches")
    job = relationship("Job", back_populates="matches")
