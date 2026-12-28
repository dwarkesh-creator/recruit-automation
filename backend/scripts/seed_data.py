"""
Seed database with sample data for testing
"""

from app.core.database import SessionLocal
from app.models.job import Job
from app.models.user import User
from app.models.candidate import CandidateProfile
from app.core.security import get_password_hash
from datetime import datetime

def seed_sample_jobs():
    """Add sample job postings"""
    db = SessionLocal()
    
    sample_jobs = [
        {
            "company_name": "TCS",
            "title": "Software Engineer - Fresher",
            "description": "Looking for fresh graduates with strong programming skills in Java, Python, or JavaScript. Excellent opportunity to work on cutting-edge projects.",
            "location": "Bangalore",
            "work_type": "On-site",
            "job_type": "Full-time",
            "package_min": 350000,
            "package_max": 450000,
            "required_skills": ["Python", "Java", "SQL", "Data Structures"],
            "preferred_skills": ["React", "Node.js", "AWS"],
            "application_url": "https://www.tcs.com/careers",
            "experience_required": "Fresher",
            "is_active": True
        },
        {
            "company_name": "Infosys",
            "title": "Junior Full Stack Developer",
            "description": "Join our dynamic team as a full-stack developer. Work on modern web applications using React and Spring Boot.",
            "location": "Hyderabad",
            "work_type": "Hybrid",
            "job_type": "Full-time",
            "package_min": 400000,
            "package_max": 500000,
            "required_skills": ["React", "JavaScript", "Java", "Spring Boot"],
            "preferred_skills": ["Docker", "Kubernetes", "MongoDB"],
            "application_url": "https://www.infosys.com/careers",
            "experience_required": "0-1 years",
            "is_active": True
        },
        {
            "company_name": "Wipro",
            "title": "Data Analyst Trainee",
            "description": "Excellent opportunity for freshers to start career in data analytics. Training will be provided.",
            "location": "Pune",
            "work_type": "On-site",
            "job_type": "Full-time",
            "package_min": 320000,
            "package_max": 400000,
            "required_skills": ["SQL", "Python", "Excel", "Statistics"],
            "preferred_skills": ["Tableau", "Power BI", "Machine Learning"],
            "application_url": "https://careers.wipro.com",
            "experience_required": "Fresher",
            "is_active": True
        },
        {
            "company_name": "Amazon India",
            "title": "SDE 1 - Software Development Engineer",
            "description": "Build innovative solutions at scale. Looking for passionate developers with strong CS fundamentals.",
            "location": "Bangalore",
            "work_type": "On-site",
            "job_type": "Full-time",
            "package_min": 700000,
            "package_max": 1000000,
            "required_skills": ["Java", "Python", "Data Structures", "Algorithms", "System Design"],
            "preferred_skills": ["AWS", "Distributed Systems", "React"],
            "application_url": "https://www.amazon.jobs/en/locations/india",
            "experience_required": "0-2 years",
            "is_active": True
        },
        {
            "company_name": "Flipkart",
            "title": "Software Development Engineer - Frontend",
            "description": "Build delightful user experiences for millions of users. Work with React, TypeScript, and modern frontend technologies.",
            "location": "Bangalore",
            "work_type": "Hybrid",
            "job_type": "Full-time",
            "package_min": 600000,
            "package_max": 800000,
            "required_skills": ["React", "JavaScript", "TypeScript", "HTML", "CSS"],
            "preferred_skills": ["Redux", "GraphQL", "Next.js"],
            "application_url": "https://www.flipkartcareers.com",
            "experience_required": "0-1 years",
            "is_active": True
        },
        {
            "company_name": "Cognizant",
            "title": "Programmer Analyst Trainee",
            "description": "Entry-level position with comprehensive training program. Work on diverse client projects.",
            "location": "Mumbai",
            "work_type": "On-site",
            "job_type": "Full-time",
            "package_min": 350000,
            "package_max": 420000,
            "required_skills": ["Java", "Python", "SQL", "Programming"],
            "preferred_skills": ["Angular", "Spring", "Git"],
            "application_url": "https://careers.cognizant.com",
            "experience_required": "Fresher",
            "is_active": True
        },
        {
            "company_name": "Paytm",
            "title": "Backend Engineer - Fresher",
            "description": "Build scalable backend systems for India's leading fintech platform. Work with cutting-edge technologies.",
            "location": "Noida",
            "work_type": "On-site",
            "job_type": "Full-time",
            "package_min": 500000,
            "package_max": 700000,
            "required_skills": ["Java", "Python", "SQL", "REST APIs", "Microservices"],
            "preferred_skills": ["Kafka", "Redis", "Docker"],
            "application_url": "https://careers.paytm.com",
            "experience_required": "0-1 years",
            "is_active": True
        },
        {
            "company_name": "Zomato",
            "title": "Software Engineer - Full Stack",
            "description": "Join our tech team to revolutionize food delivery. Work on web and mobile applications.",
            "location": "Bangalore",
            "work_type": "On-site",
            "job_type": "Full-time",
            "package_min": 550000,
            "package_max": 750000,
            "required_skills": ["React", "Node.js", "Python", "MongoDB", "REST APIs"],
            "preferred_skills": ["React Native", "AWS", "Redis"],
            "application_url": "https://www.zomato.com/careers",
            "experience_required": "0-2 years",
            "is_active": True
        },
    ]
    
    try:
        for job_data in sample_jobs:
            # Check if job already exists
            existing = db.query(Job).filter(
                Job.company_name == job_data["company_name"],
                Job.title == job_data["title"]
            ).first()
            
            if not existing:
                job = Job(**job_data)
                db.add(job)
        
        db.commit()
        print(f"✓ Added {len(sample_jobs)} sample jobs")
        
    except Exception as e:
        print(f"✗ Error seeding jobs: {e}")
        db.rollback()
    finally:
        db.close()


def seed_test_user():
    """Create a test user with profile"""
    db = SessionLocal()
    
    try:
        # Check if user exists
        existing_user = db.query(User).filter(User.email == "test@example.com").first()
        
        if not existing_user:
            # Create test user
            user = User(
                email="test@example.com",
                hashed_password=get_password_hash("password123"),
                full_name="Test Candidate",
                phone="9876543210",
                is_active=True,
                is_verified=True
            )
            db.add(user)
            db.commit()
            db.refresh(user)
            
            # Create profile
            profile = CandidateProfile(
                user_id=user.id,
                degree="B.Tech",
                specialization="Computer Science",
                institution="Sample University",
                cgpa=8.5,
                graduation_year=2024,
                technical_skills=["Python", "Java", "React", "SQL", "Data Structures"],
                soft_skills=["Communication", "Team Work", "Problem Solving"],
                preferences={
                    "locations": ["Bangalore", "Hyderabad", "Remote"],
                    "min_package": 400000,
                    "max_package": 800000,
                    "job_types": ["Full-time"]
                },
                linkedin_url="https://linkedin.com/in/testuser",
                github_url="https://github.com/testuser"
            )
            db.add(profile)
            db.commit()
            
            print("✓ Created test user:")
            print("  Email: test@example.com")
            print("  Password: password123")
        else:
            print("✓ Test user already exists")
            
    except Exception as e:
        print(f"✗ Error creating test user: {e}")
        db.rollback()
    finally:
        db.close()


if __name__ == "__main__":
    print("Seeding database with sample data...\n")
    seed_sample_jobs()
    seed_test_user()
    print("\nDatabase seeding completed!")
