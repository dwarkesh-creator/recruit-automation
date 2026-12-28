# Recruit Automated - Autonomous Job Application Platform

An intelligent recruitment platform that **autonomously discovers, matches, and applies to jobs** on behalf of fresh graduates in India. The system automatically registers candidates on company career portals with ATS-optimized resumes.

## Features

- 🤖 **Autonomous Job Discovery**: Automatically scrapes and monitors 15+ major tech companies in India
- 🎯 **AI-Powered Matching**: Multi-factor algorithm matches qualifications, skills, and preferences
- 📄 **ATS Resume Optimization**: Automatically edits and optimizes resume for each specific job
- 🔄 **Automatic Portal Registration**: Registers candidate on company career portals autonomously
- ✅ **Smart Application**: Auto-fills forms, uploads optimized resume, submits applications
- 🔔 **Shortlist Notifications**: Real-time alerts when candidate gets shortlisted
- 📊 **Application Tracking**: Monitor status of all autonomous applications

## Tech Stack

### Backend
- **FastAPI** - Modern Python web framework
- **PostgreSQL** - Primary database
- **Redis** - Caching and task queue
- **Celery** - Background job processing
- **Selenium** - Browser automation for applications
- **spaCy** - NLP for resume parsing and matching
- **scikit-learn** - ML-based matching algorithms

### Frontend
- **React** - UI framework
- **TailwindCSS** - Styling
- **Axios** - API client
- **React Router** - Navigation

## Project Structure

```
recruit-automated/
├── backend/              # FastAPI backend
├── frontend/             # React frontend
├── docker-compose.yml    # Container orchestration
└── README.md
```

## Setup Instructions

### Prerequisites
- Python 3.10+
- Node.js 18+
- PostgreSQL 14+
- Redis 7+

### Backend Setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
pip install -r requirements.txt
python -m spacy download en_core_web_sm
```

Create `.env` file in backend/:
```
DATABASE_URL=postgresql://user:password@localhost:5432/recruit_db
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=your-secret-key-here
SENDGRID_API_KEY=your-sendgrid-key
```

Run migrations:
```bash
alembic upgrade head
```

Start backend:
```bash
uvicorn app.main:app --reload
```

Start Celery worker:
```bash
celery -A app.tasks.celery_app worker --loglevel=info
```

### Frontend Setup

```bash
cd frontend
npm install
npm start
```

## Usage

1. **Candidate Registration**: Sign up and upload master resume
2. **Profile Setup**: Add qualifications, skills, preferences (package, location, role)
3. **Autonomous Matching**: System continuously finds and scores relevant jobs
4. **Review Matches**: View matched jobs with package, role, location, and required skills
5. **Approve Application**: Click to authorize autonomous application
6. **System Applies**: Platform automatically:
   - Edits resume for specific job (ATS optimization)
   - Registers on company career portal
   - Fills all required forms
   - Uploads optimized resume
   - Submits application
7. **Get Notified**: Receive alerts when shortlisted for interviews

## API Documentation

Once backend is running, visit: `http://localhost:8000/docs`

## Development Roadmap

### Phase 1 (MVP)
- [x] Project setup
- [ ] User authentication
- [ ] Resume upload and parsing
- [ ] Job scraping service
- [ ] Basic matching algorithm
- [ ] Swipe UI
- [ ] Application automation

### Phase 2
- [ ] Advanced ML matching
- [ ] Email recruiter feature
- [ ] Application tracking
- [ ] Notification system

### Phase 3
- [ ] Company partnerships
- [ ] Analytics dashboard
- [ ] Mobile app

## Legal & Compliance

⚠️ **Important Notes**:
- Respect website Terms of Service when scraping
- Obtain user consent for auto-applying
- Ensure GDPR/data privacy compliance
- Use rate limiting to avoid overloading servers

## Contributing

This is a private project. For collaboration inquiries, contact the maintainer.

## License

Proprietary - All rights reserved
