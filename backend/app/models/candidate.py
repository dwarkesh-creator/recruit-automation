from sqlalchemy import Column, Integer, String, Float, ForeignKey, ARRAY, JSON, DateTime, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class CandidateProfile(Base):
    __tablename__ = "candidate_profiles"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    
    # Academic Details
    degree = Column(String, nullable=True)  # B.Tech, B.E., BCA, MBA, etc.
    specialization = Column(String, nullable=True)  # CS, IT, Mechanical, etc.
    institution = Column(String, nullable=True)
    cgpa = Column(Float, nullable=True)
    graduation_year = Column(Integer, nullable=True)
    
    # Skills (stored as array)
    technical_skills = Column(ARRAY(String), default=list)  # ["Python", "Java", "React"]
    soft_skills = Column(ARRAY(String), default=list)  # ["Communication", "Leadership"]
    
    # Preferences (stored as JSON)
    preferences = Column(JSON, default={})
    # Example: {
    #   "locations": ["Bangalore", "Mumbai", "Remote"],
    #   "min_package": 300000,
    #   "max_package": 800000,
    #   "job_types": ["Full-time", "Internship"],
    #   "industries": ["Tech", "Finance", "E-commerce"]
    # }
    
    # Additional Info
    bio = Column(String, nullable=True)
    linkedin_url = Column(String, nullable=True)
    github_url = Column(String, nullable=True)
    portfolio_url = Column(String, nullable=True)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    user = relationship("User", back_populates="profile")


class Resume(Base):
    __tablename__ = "resumes"
    
    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    
    file_path = Column(String, nullable=False)
    file_name = Column(String, nullable=False)
    file_type = Column(String, nullable=False)  # pdf, docx
    
    # Parsed Data
    parsed_data = Column(JSON, nullable=True)  # Full extracted text and structure
    ats_score = Column(Float, default=0.0)  # Score out of 100
    
    is_active = Column(Boolean, default=True)  # Mark one as primary
    
    uploaded_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationships
    user = relationship("User", back_populates="resumes")
