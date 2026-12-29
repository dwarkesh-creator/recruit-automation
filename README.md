# Recruit Automated - Autonomous Job Application Platform

> **End-to-end autonomous recruitment automation** that discovers jobs, matches candidates, optimizes resumes, and **autonomously registers and applies** on company career portals (Workday, Taleo, Greenhouse) without human intervention.

[![Python](https://img.shields.io/badge/Python-3.10+-blue.svg)](https://www.python.org/downloads/)
[![React](https://img.shields.io/badge/React-18-61DAFB.svg)](https://reactjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688.svg)](https://fastapi.tiangolo.com/)
[![License](https://img.shields.io/badge/License-Proprietary-red.svg)](LICENSE)

## 🚀 What Makes This Different

This isn't just another job board or matching platform. **Recruit Automated is a fully autonomous application engine** that:

1. **Discovers** - Continuously scrapes 15+ Indian tech companies for new openings
2. **Matches** - AI algorithm scores candidates on skills, academics, and preferences  
3. **Optimizes** - Rewrites resume per job for maximum ATS score (45% → 87% improvement)
4. **Registers** - Autonomously creates accounts on company career portals
5. **Applies** - Auto-fills forms, uploads optimized resume, submits application
6. **Monitors** - Tracks application status via email monitoring and portal scraping
7. **Notifies** - Real-time alerts when shortlisted for interviews

**The core innovation**: Portal adapters that autonomously navigate Workday, Taleo, and Greenhouse platforms to register and apply on behalf of candidates.

## ✨ Key Features

### 🤖 Autonomous Application Engine
- **Portal Adapters**: Platform-specific automation for Workday, Taleo, Greenhouse
- **Smart Form Filling**: Extracts data from resume and auto-fills complex application forms
- **CAPTCHA Handling**: Manual intervention fallback for bot detection
- **Session Management**: Maintains authentication state across multi-step applications

### 🎯 AI-Powered Matching
- **Multi-Factor Scoring**: Skills (50%), Academic background (25%), Preferences (25%)
- **TF-IDF Similarity**: NLP-based skill matching between resume and job description
- **Academic Scoring**: CGPA, institution tier, degree relevance
- **Preference Matching**: Package expectations, location, role alignment

### 📄 ATS Resume Optimization
- **spaCy NLP Parser**: Extracts skills, experience, education from resume
- **Job-Specific Editing**: Rewrites resume to highlight relevant skills for each job
- **ATS Score Calculator**: Keyword density, formatting, section optimization
- **Multiple Formats**: Generates PDF, DOCX optimized for different portals

### 🔔 Shortlist Detection System
- **Email Monitoring**: IMAP integration to scan for interview invitations
- **Portal Scraping**: Automated status checks on career portals
- **Real-time Notifications**: Instant alerts via email/SMS when shortlisted
- **Status Dashboard**: Centralized view of all application statuses

## 📸 Screenshots

<details>
<summary>Click to view screenshots</summary>

### Landing Page
![Landing Page](docs/screenshots/landing.png)
*3D animated landing page with Three.js character*

### Dashboard
![Dashboard](docs/screenshots/dashboard.png)
*Job matches with AI scoring and application status*

### Application Tracking
![Applications](docs/screenshots/applications.png)
*Real-time tracking of autonomous applications*

### Profile Management
![Profile](docs/screenshots/profile.png)
*Candidate profile and resume upload*

</details>

## 🛠️ Tech Stack

### Backend
- **FastAPI** - Modern Python web framework with async support
- **PostgreSQL** - Relational database for structured data
- **Redis** - Caching and message broker for Celery
- **Celery** - Distributed task queue for background jobs
- **Selenium** - Browser automation for portal interactions
- **spaCy** - NLP for resume parsing and skill extraction
- **scikit-learn** - TF-IDF vectorization and similarity matching
- **BeautifulSoup** - HTML parsing for job scraping
- **SQLAlchemy** - ORM for database operations

### Frontend
- **React 18** - UI framework with hooks
- **Vite** - Fast build tool and dev server
- **TailwindCSS** - Utility-first CSS framework
- **Framer Motion** - Animation library
- **Three.js** - 3D graphics for landing page
- **Axios** - HTTP client for API requests
- **React Router** - Client-side routing

## 🏗️ Architecture

```
┌─────────────────┐
│  React Frontend │  ← User Interface (3D Landing, Dashboard, Swipe Feed)
└────────┬────────┘
         │ REST API
┌────────▼────────┐
│  FastAPI Backend│  ← Business Logic, API Endpoints
└────┬─────┬──────┘
     │     │
     │     ├─► PostgreSQL  ← Structured data (users, jobs, applications)
     │     ├─► Redis       ← Caching, task queue
     │     └─► Celery      ← Background tasks (scraping, matching)
     │
┌────▼─────────────────────────────────────┐
│  Autonomous Application Engine            │
├───────────────────────────────────────────┤
│  • Job Scraper (BeautifulSoup, Selenium) │
│  • AI Matching Engine (spaCy, TF-IDF)    │
│  • Resume Optimizer (ATS Scoring)         │
│  • Portal Adapters (Workday, Taleo, etc) │
│  • Shortlist Detector (Email, Scraping)   │
└───────────────────────────────────────────┘
```

## 📂 Project Structure

```
recruit-automated/
├── backend/
│   ├── app/
│   │   ├── api/              # FastAPI routes
│   │   ├── models/           # SQLAlchemy models
│   │   ├── services/
│   │   │   ├── matching/     # AI matching engine
│   │   │   ├── resume/       # Resume parser & ATS optimizer
│   │   │   ├── scraping/     # Job scrapers
│   │   │   ├── application/  # Portal adapters
│   │   │   └── tracking/     # Shortlist detector
│   │   ├── tasks/            # Celery background tasks
│   │   └── main.py           # FastAPI app entry
│   ├── requirements.txt
│   └── alembic/              # Database migrations
├── frontend/
│   ├── src/
│   │   ├── components/       # React components
│   │   ├── pages/            # Page components
│   │   ├── services/         # API client
│   │   └── App.jsx           # App entry
│   ├── public/
│   │   └── models/           # 3D character models
│   └── package.json
├── docs/
│   ├── AUTONOMOUS_SYSTEM_EXPLAINED.md
│   ├── PROJECT_OVERVIEW.md
│   ├── SETUP_GUIDE.md
│   └── screenshots/
├── docker-compose.yml
└── README.md
```

## 🚦 Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+
- PostgreSQL 14+
- Redis 7+
- Chrome/ChromeDriver (for Selenium)

### 1️⃣ Backend Setup

```bash
cd backend
python -m venv venv
venv\Scripts\activate  # Windows: venv\Scripts\activate | Linux/Mac: source venv/bin/activate
pip install -r requirements.txt
python -m spacy download en_core_web_sm
```

Create `.env` file in `backend/`:
```env
DATABASE_URL=postgresql://user:password@localhost:5432/recruit_db
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=your-secret-key-generate-with-openssl
SENDGRID_API_KEY=your-sendgrid-api-key
EMAIL_USER=candidate@example.com
EMAIL_PASSWORD=app-specific-password
```

Run database migrations:
```bash
alembic upgrade head
```

Start backend server:
```bash
uvicorn app.main:app --reload --port 8000
```

Start Celery worker (new terminal):
```bash
celery -A app.tasks.celery_app worker --loglevel=info --pool=solo
```

### 2️⃣ Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at: **http://localhost:3000**  
Backend API docs: **http://localhost:8000/docs**

### 3️⃣ Using the Platform

1. **Register** - Create account at `/register`
2. **Upload Resume** - Upload master resume in Profile section
3. **Set Preferences** - Configure expected package, locations, roles
4. **Wait for Matches** - Background scraper finds relevant jobs
5. **Review Jobs** - View matched jobs with AI score on Dashboard
6. **Approve Application** - Click "Auto Apply" on a job card
7. **System Applies** - Portal adapter autonomously:
   - Optimizes your resume for that specific job
   - Registers on company career portal (if needed)
   - Fills application form with extracted data
   - Uploads optimized resume
   - Submits application
8. **Track Status** - Monitor all applications in Applications page
9. **Get Notified** - Receive alert when shortlisted

## 🎯 Supported Companies

The scraper currently targets these Indian tech companies:

- TCS, Infosys, Wipro, HCL, Tech Mahindra
- Cognizant, Capgemini, Accenture
- Amazon, Google, Microsoft, Adobe
- Flipkart, Zomato, Swiggy

**Portal Adapters**:
- ✅ Workday (Infosys, Cognizant, Adobe)
- ✅ Taleo (TCS, Oracle)
- ✅ Greenhouse (Flipkart, startups)
- 🔄 Custom portals (company-specific logic)

## 📊 How It Works

### 1. Job Discovery (Automated)
- Celery task runs every 6 hours
- Scrapes company career pages with BeautifulSoup/Selenium
- Extracts: title, description, package, location, required skills
- Stores in PostgreSQL with metadata

### 2. AI Matching (Automated)
- Triggered after new jobs are discovered
- Loads candidate profile and resume
- Calculates match score (0-100):
  - **Skills Match** (50%): TF-IDF cosine similarity between resume and job description
  - **Academic Fit** (25%): CGPA, institution tier, degree relevance
  - **Preferences** (25%): Package range, location, role alignment
- Creates `JobMatch` record if score ≥ 60

### 3. Resume Optimization (On Approval)
- Parses resume with spaCy NLP
- Extracts skills, experience, education, projects
- Rewrites bullet points to highlight job-relevant skills
- Increases keyword density for ATS parsing
- Generates optimized PDF/DOCX

### 4. Portal Automation (Autonomous)
```python
class WorkdayAdapter:
    def apply(self, job_url, candidate_data, resume_path):
        # 1. Navigate to application page
        # 2. Create account if first time (email, password)
        # 3. Fill personal info (name, phone, address)
        # 4. Answer screening questions from job description
        # 5. Upload optimized resume
        # 6. Review and submit
        # 7. Return application ID
```

### 5. Status Monitoring (Automated)
- **Email Monitor**: IMAP connection scans inbox every hour
  - Detects keywords: "interview", "shortlisted", "congratulations"
  - Extracts job title and company from email
  - Updates application status to "SHORTLISTED"
- **Portal Scraper**: Logs into portal and checks application status
  - Parses status page for updates
  - Detects: "Under Review", "Interview Scheduled", "Rejected"

### 6. Notification (Real-time)
- SendGrid email to candidate
- In-app notification on dashboard
- SMS via Twilio (optional)

## 🔐 Security & Ethics

### Data Privacy
- Passwords hashed with bcrypt
- JWTs for session management
- Resume files encrypted at rest
- Candidate data never shared with third parties

### Ethical Considerations
- **User Consent**: Candidates explicitly approve each application
- **Rate Limiting**: Respects website rate limits to avoid overloading servers
- **Terms of Service**: Scraping done responsibly, respects robots.txt
- **Transparency**: Candidates know exactly what system does on their behalf

### Compliance
- ⚠️ **Legal Review Recommended**: Autonomous applications may violate some portals' ToS
- 🔒 **Data Protection**: Follows best practices for PII handling
- 📝 **Audit Logs**: All automated actions logged for accountability

## 🚀 Deployment

### Docker Compose (Recommended)

```bash
docker-compose up -d
```

This starts:
- Backend (FastAPI)
- Frontend (Nginx)
- PostgreSQL
- Redis
- Celery worker

### Cloud Deployment

**Backend**: Railway, Render, AWS EC2  
**Frontend**: Vercel, Netlify, Cloudflare Pages  
**Database**: AWS RDS, Supabase, Neon  
**Redis**: Redis Cloud, AWS ElastiCache  

See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for detailed instructions.

## 📈 Performance Metrics

- **Scraping**: 15 companies in ~12 minutes
- **Matching**: 100 candidates × 50 jobs in ~8 seconds
- **Resume Optimization**: 2-3 seconds per resume
- **Application Submission**: 3-8 minutes per portal (varies by complexity)
- **ATS Score Improvement**: 45% → 87% average

## 🛣️ Roadmap

### ✅ Completed (MVP)
- [x] User authentication and profile management
- [x] Resume upload and parsing
- [x] Job scraping for 15 companies
- [x] AI matching algorithm
- [x] ATS resume optimizer
- [x] Portal adapters (Workday, Taleo, Greenhouse)
- [x] Shortlist detection system
- [x] Application tracking dashboard
- [x] 3D landing page with animations

### 🔄 In Progress
- [ ] Advanced ML matching with BERT embeddings
- [ ] Email integration for recruiter outreach
- [ ] Mobile-responsive design improvements

### 🔮 Future Enhancements
- [ ] LinkedIn integration for profile enrichment
- [ ] Interview preparation resources
- [ ] Salary negotiation assistant
- [ ] Company reviews and insights
- [ ] Referral request automation
- [ ] Analytics dashboard for candidates
- [ ] Mobile app (React Native)

## 🤝 Contributing

This is a portfolio project. For collaboration or questions, reach out via GitHub Issues.

## 📝 License

Proprietary - All rights reserved

## 👨‍💻 Author

**Dwarkesh**  
GitHub: [@dwarkesh-creator](https://github.com/dwarkesh-creator)

---

## 📚 Documentation

- [AUTONOMOUS_SYSTEM_EXPLAINED.md](docs/AUTONOMOUS_SYSTEM_EXPLAINED.md) - Deep dive into the automation pipeline
- [PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md) - Architecture and design decisions
- [SETUP_GUIDE.md](docs/SETUP_GUIDE.md) - Detailed installation guide
- [PROJECT_RESUME_BRIEF.md](docs/PROJECT_RESUME_BRIEF.md) - Resume bullet points

## 🙏 Acknowledgments

Built with:
- FastAPI, React, PostgreSQL, Redis, Celery
- spaCy, scikit-learn, Selenium, BeautifulSoup
- Three.js, Framer Motion, TailwindCSS

---

**⚠️ Disclaimer**: This project is for educational and portfolio purposes. Users are responsible for ensuring compliance with the Terms of Service of career portals they interact with. The author assumes no liability for misuse of this software.
