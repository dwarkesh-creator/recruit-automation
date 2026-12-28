from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Boolean, Text, JSON
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class Application(Base):
    __tablename__ = "applications"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False)
    
    # Application Details
    status = Column(String, default="pending")  # pending, applied, shortlisted, rejected, interview_scheduled
    resume_version = Column(String, nullable=True)  # Path to the resume used
    
    # Email Details
    email_sent = Column(Boolean, default=False)
    email_sent_at = Column(DateTime(timezone=True), nullable=True)
    recruiter_email = Column(String, nullable=True)
    
    # Portal Application
    portal_applied = Column(Boolean, default=False)
    portal_application_id = Column(String, nullable=True)  # If portal returns an ID
    portal_applied_at = Column(DateTime(timezone=True), nullable=True)
    
    # Cover Letter / Message
    cover_letter = Column(Text, nullable=True)
    
    # Tracking
    applied_at = Column(DateTime(timezone=True), server_default=func.now())
    last_status_update = Column(DateTime(timezone=True), nullable=True)
    
    # Additional metadata
    metadata = Column(JSON, default={})
    
    # Relationships
    user = relationship("User", back_populates="applications")
    job = relationship("Job", back_populates="applications")
    tracking = relationship("ApplicationTracking", back_populates="application")


class ApplicationTracking(Base):
    __tablename__ = "application_tracking"
    
    id = Column(Integer, primary_key=True, index=True)
    application_id = Column(Integer, ForeignKey("applications.id"), nullable=False)
    
    status = Column(String, nullable=False)
    notes = Column(Text, nullable=True)
    updated_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    application = relationship("Application", back_populates="tracking")
