# Recruit Automated - Setup Guide

Complete setup instructions for the recruitment automation platform.

---

## Prerequisites

- **Python 3.10+**
- **Node.js 18+**
- **PostgreSQL 14+**
- **Redis 7+**
- **Git**

Optional (for Docker):
- **Docker**
- **Docker Compose**

---

## Option 1: Docker Setup (Recommended)

### 1. Clone and Configure

```bash
cd "C:\Users\Dwarkesh\Desktop\Placement Projects\recruit automated"

# Copy environment file
Copy-Item backend\.env.example backend\.env

# Edit backend\.env with your configurations
# - Set SECRET_KEY (generate with: python -c "import secrets; print(secrets.token_urlsafe(32))")
# - Add SendGrid API key for email functionality
# - Adjust other settings as needed
```

### 2. Build and Run

```bash
# Build and start all services
docker-compose up -d

# Check logs
docker-compose logs -f

# Run database migrations
docker-compose exec backend alembic upgrade head

# Create initial data (optional)
docker-compose exec backend python scripts/seed_data.py
```

### 3. Access Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Docs**: http://localhost:8000/docs

### 4. Stop Services

```bash
docker-compose down

# Remove volumes (clean restart)
docker-compose down -v
```

---

## Option 2: Local Development Setup

### Backend Setup

#### 1. Install PostgreSQL and Redis

```powershell
# Install via Chocolatey (if not already installed)
choco install postgresql14 redis-64

# Start services
redis-server
# PostgreSQL should auto-start as a Windows service
```

#### 2. Create Database

```powershell
# Access PostgreSQL
psql -U postgres

# In psql:
CREATE DATABASE recruit_db;
\q
```

#### 3. Setup Python Environment

```powershell
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
.\venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Download spaCy model
python -m spacy download en_core_web_sm

# Copy and configure environment
Copy-Item .env.example .env

# Edit .env file with your settings:
# - DATABASE_URL=postgresql://postgres:your_password@localhost:5432/recruit_db
# - REDIS_URL=redis://localhost:6379/0
# - SECRET_KEY=your-secret-key
# - SENDGRID_API_KEY=your-sendgrid-key (for email feature)
```

#### 4. Run Database Migrations

```powershell
# Generate migration (first time)
alembic revision --autogenerate -m "Initial migration"

# Apply migrations
alembic upgrade head
```

#### 5. Start Backend Server

```powershell
# Start FastAPI server
uvicorn app.main:app --reload

# In separate terminal: Start Celery worker
celery -A app.tasks.celery_app worker --loglevel=info --pool=solo

# In another terminal: Start Celery beat (scheduler)
celery -A app.tasks.celery_app beat --loglevel=info
```

### Frontend Setup

```powershell
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

### Access Application

- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Documentation**: http://localhost:8000/docs

---

## Configuration

### Environment Variables (backend/.env)

```env
# Required
DATABASE_URL=postgresql://postgres:password@localhost:5432/recruit_db
REDIS_URL=redis://localhost:6379/0
SECRET_KEY=your-secret-key-here

# Optional but recommended
SENDGRID_API_KEY=your-sendgrid-api-key
EMAIL_FROM=noreply@yourdomain.com

# Scraping settings
SCRAPING_DELAY=2
USER_AGENT=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36

# File uploads
UPLOAD_DIR=./uploads
MAX_UPLOAD_SIZE=10485760

# CORS
CORS_ORIGINS=http://localhost:3000,http://localhost:5173
```

---

## Running Background Tasks

### Manual Job Scraping

```python
# In Python shell or script
from app.tasks.job_scraping_tasks import scrape_all_companies

# Trigger scraping task
result = scrape_all_companies.delay()

# Check result
print(result.get())
```

### Scheduled Tasks (Celery Beat)

Configure periodic tasks in `backend/app/tasks/celery_app.py`:

```python
from celery.schedules import crontab

celery_app.conf.beat_schedule = {
    'scrape-jobs-daily': {
        'task': 'scrape_all_companies',
        'schedule': crontab(hour=2, minute=0),  # Run at 2 AM daily
    },
    'generate-matches-daily': {
        'task': 'generate_matches_for_all_users',
        'schedule': crontab(hour=3, minute=0),  # Run at 3 AM daily
    },
    'cleanup-old-jobs-weekly': {
        'task': 'cleanup_old_jobs',
        'schedule': crontab(day_of_week=1, hour=4, minute=0),  # Monday 4 AM
    },
}
```

---

## Usage

### 1. Register as a Candidate

- Go to http://localhost:3000/register
- Create account with email and password
- Complete your profile (education, skills, preferences)
- Upload your resume (PDF or DOCX)

### 2. Browse Job Matches

- Navigate to "Swipe Jobs" page
- View personalized job recommendations
- Swipe left (not interested) or right (interested)

### 3. Apply to Jobs

- After swiping right, choose application options:
  - Apply via company portal (semi-automated)
  - Send email to recruiter (optional)
- Track application status in "Applications" page

### 4. Admin Tasks

#### Add New Companies to Scrape

Edit `backend/app/services/scraping/job_scraper.py`:

```python
INDIAN_TECH_COMPANIES = [
    {"name": "New Company", "careers_url": "https://company.com/careers"},
    # ... existing companies
]
```

#### Trigger Manual Job Scraping

```bash
# Using Celery CLI
celery -A app.tasks.celery_app call scrape_all_companies

# Or via Python
python -c "from app.tasks.job_scraping_tasks import scrape_all_companies; scrape_all_companies.delay()"
```

---

## Troubleshooting

### Database Connection Error

```powershell
# Check PostgreSQL is running
Get-Service postgresql*

# Test connection
psql -U postgres -d recruit_db
```

### Redis Connection Error

```powershell
# Check Redis is running
redis-cli ping
# Should return: PONG
```

### Celery Not Processing Tasks

```powershell
# Check Celery worker logs
celery -A app.tasks.celery_app inspect active

# Restart worker
# Press Ctrl+C to stop, then restart
celery -A app.tasks.celery_app worker --loglevel=info --pool=solo
```

### Frontend Not Connecting to Backend

- Check CORS settings in `backend/app/core/config.py`
- Ensure backend is running on http://localhost:8000
- Check browser console for errors

### Selenium/Chrome Issues

```powershell
# Install/update Chrome
choco upgrade googlechrome

# Install ChromeDriver (matches Chrome version)
# Download from: https://chromedriver.chromium.org/downloads
# Place in PATH or backend directory
```

---

## Production Deployment

### Security Checklist

- [ ] Change `SECRET_KEY` to a strong random value
- [ ] Set `DEBUG=False` in production
- [ ] Use environment-specific `.env` files
- [ ] Enable HTTPS/SSL
- [ ] Restrict CORS origins to your domain
- [ ] Use strong database passwords
- [ ] Enable PostgreSQL SSL connections
- [ ] Set up firewall rules
- [ ] Regular security updates

### Performance Optimization

- Use Gunicorn with multiple workers instead of Uvicorn
- Enable Redis persistence for Celery results
- Set up PostgreSQL connection pooling
- Use CDN for frontend assets
- Enable gzip compression
- Implement rate limiting on API endpoints

### Monitoring

- Set up application logging (Sentry, LogRocket)
- Monitor Celery task queue
- Database performance monitoring
- Set up alerts for failures

---

## Legal Considerations

⚠️ **Important**: This platform scrapes job data from company websites.

**Before deploying**:
1. Review each company's Terms of Service regarding automated access
2. Implement rate limiting to avoid overloading servers
3. Consider partnering with companies for official API access
4. Ensure compliance with data protection laws (GDPR, etc.)
5. Add user consent for data processing
6. Implement proper data retention policies

**Recommended approach**:
- Start with companies that provide official APIs
- Build partnerships with HR departments
- Use aggregator platforms (Naukri, LinkedIn) APIs where available
- Always respect robots.txt and rate limits

---

## Support & Contributing

For issues or feature requests, create an issue in the repository.

For questions about setup, check the documentation or existing issues first.

---

## License

Proprietary - All rights reserved
