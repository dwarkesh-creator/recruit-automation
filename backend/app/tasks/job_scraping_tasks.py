"""
Celery tasks for job scraping and matching
"""

from celery import shared_task
from sqlalchemy.orm import Session
from app.core.database import SessionLocal
from app.models.job import Job
from app.services.scraping.job_scraper import JobScraper, INDIAN_TECH_COMPANIES
from app.services.matching.engine import MatchingEngine
from app.models.candidate import CandidateProfile
from app.models.job import JobMatch
from app.models.user import User
import logging

logger = logging.getLogger(__name__)


@shared_task(name="scrape_all_companies")
def scrape_all_companies():
    """
    Scrape jobs from all configured companies
    Run this task periodically (e.g., daily)
    """
    db = SessionLocal()
    scraper = JobScraper()
    
    try:
        logger.info("Starting job scraping for all companies...")
        
        # Scrape jobs
        jobs_data = scraper.scrape_multiple_companies(INDIAN_TECH_COMPANIES)
        
        logger.info(f"Scraped {len(jobs_data)} jobs")
        
        # Save to database
        new_jobs_count = 0
        for job_data in jobs_data:
            # Check if job already exists (simple duplicate check by title + company)
            existing = db.query(Job).filter(
                Job.company_name == job_data['company_name'],
                Job.title == job_data['title']
            ).first()
            
            if not existing:
                job = Job(**job_data)
                db.add(job)
                new_jobs_count += 1
        
        db.commit()
        
        logger.info(f"Added {new_jobs_count} new jobs to database")
        
        return {
            "status": "success",
            "total_scraped": len(jobs_data),
            "new_jobs": new_jobs_count
        }
        
    except Exception as e:
        logger.error(f"Error in job scraping: {e}")
        db.rollback()
        return {
            "status": "error",
            "message": str(e)
        }
    finally:
        db.close()


@shared_task(name="scrape_single_company")
def scrape_single_company(company_name: str, careers_url: str):
    """
    Scrape jobs from a single company
    """
    db = SessionLocal()
    scraper = JobScraper()
    
    try:
        logger.info(f"Scraping {company_name}...")
        
        jobs_data = scraper.scrape_company_careers(company_name, careers_url)
        
        new_jobs_count = 0
        for job_data in jobs_data:
            existing = db.query(Job).filter(
                Job.company_name == job_data['company_name'],
                Job.title == job_data['title']
            ).first()
            
            if not existing:
                job = Job(**job_data)
                db.add(job)
                new_jobs_count += 1
        
        db.commit()
        
        logger.info(f"Added {new_jobs_count} new jobs from {company_name}")
        
        return {
            "status": "success",
            "company": company_name,
            "new_jobs": new_jobs_count
        }
        
    except Exception as e:
        logger.error(f"Error scraping {company_name}: {e}")
        db.rollback()
        return {
            "status": "error",
            "company": company_name,
            "message": str(e)
        }
    finally:
        db.close()


@shared_task(name="generate_matches_for_all_users")
def generate_matches_for_all_users():
    """
    Generate job matches for all active users
    Run this after scraping new jobs or periodically
    """
    db = SessionLocal()
    
    try:
        logger.info("Generating matches for all users...")
        
        # Get all users with profiles
        users = db.query(User).join(CandidateProfile).filter(User.is_active == True).all()
        
        matches_generated = 0
        
        for user in users:
            try:
                count = generate_matches_for_user_task(user.id, db)
                matches_generated += count
            except Exception as e:
                logger.error(f"Error generating matches for user {user.id}: {e}")
                continue
        
        logger.info(f"Generated {matches_generated} total matches for {len(users)} users")
        
        return {
            "status": "success",
            "users_processed": len(users),
            "matches_generated": matches_generated
        }
        
    except Exception as e:
        logger.error(f"Error in generate_matches_for_all_users: {e}")
        return {
            "status": "error",
            "message": str(e)
        }
    finally:
        db.close()


def generate_matches_for_user_task(user_id: int, db: Session) -> int:
    """
    Helper function to generate matches for a single user
    """
    profile = db.query(CandidateProfile).filter(
        CandidateProfile.user_id == user_id
    ).first()
    
    if not profile:
        return 0
    
    # Get jobs not yet matched
    existing_job_ids = db.query(JobMatch.job_id).filter(
        JobMatch.user_id == user_id
    ).all()
    existing_job_ids = [jid[0] for jid in existing_job_ids]
    
    new_jobs = db.query(Job).filter(
        Job.is_active == True,
        ~Job.id.in_(existing_job_ids)
    ).all()
    
    if not new_jobs:
        return 0
    
    engine = MatchingEngine()
    matches_created = 0
    
    for job in new_jobs:
        # Prepare data
        candidate_data = {
            "technical_skills": profile.technical_skills or [],
            "soft_skills": profile.soft_skills or [],
            "degree": profile.degree,
            "cgpa": profile.cgpa,
            "graduation_year": profile.graduation_year,
            "preferences": profile.preferences or {}
        }
        
        job_data = {
            "title": job.title,
            "required_skills": job.required_skills or [],
            "preferred_skills": job.preferred_skills or [],
            "location": job.location,
            "package_min": job.package_min,
            "package_max": job.package_max,
            "job_type": job.job_type
        }
        
        # Calculate match
        overall_score, match_details = engine.calculate_match_score(candidate_data, job_data)
        
        # Only create matches above threshold
        if overall_score >= 30:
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
            matches_created += 1
    
    db.commit()
    return matches_created


@shared_task(name="cleanup_old_jobs")
def cleanup_old_jobs(days_old: int = 30):
    """
    Mark old job postings as inactive
    """
    db = SessionLocal()
    
    try:
        from datetime import datetime, timedelta
        
        cutoff_date = datetime.utcnow() - timedelta(days=days_old)
        
        updated = db.query(Job).filter(
            Job.scraped_at < cutoff_date,
            Job.is_active == True
        ).update({"is_active": False})
        
        db.commit()
        
        logger.info(f"Marked {updated} jobs as inactive (older than {days_old} days)")
        
        return {
            "status": "success",
            "jobs_deactivated": updated
        }
        
    except Exception as e:
        logger.error(f"Error in cleanup_old_jobs: {e}")
        db.rollback()
        return {
            "status": "error",
            "message": str(e)
        }
    finally:
        db.close()
