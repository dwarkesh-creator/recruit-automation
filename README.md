# Recruit Automated - Tinder for Recruitment

An intelligent recruitment platform that automates job discovery, matching, and application for fresh graduates in India.

## Features

- 🎯 **Smart Job Matching**: AI-powered matching based on skills, academics, and preferences
- 📄 **ATS Optimization**: Automatic resume formatting for better ATS scores
- 🔄 **Swipe Interface**: Tinder-style UI for job discovery
- 🤖 **Auto-Application**: Semi-automated application to company portals
- 📧 **Recruiter Outreach**: Optional direct email to recruiters
- 📊 **Application Tracking**: Real-time status updates and notifications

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

1. **Candidate Registration**: Sign up and upload resume
2. **Profile Setup**: Add skills, preferences, academic details
3. **Job Discovery**: Swipe through matched jobs
4. **Apply**: Swipe right to auto-apply or email recruiter
5. **Track**: Monitor application status in dashboard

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
