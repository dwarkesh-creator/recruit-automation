# RecruitOS

RecruitOS is a job discovery and application preparation workspace for students and early-career candidates. It brings India-focused job listings, company updates, resume preparation, recruiter contact lookup, and reviewed email drafts into one place.

## Features

### Job discovery and matching
- Aggregates India-located openings from supported public ATS feeds, including Greenhouse, Lever, Ashby, and SmartRecruiters.
- Scores listings against the skills in your profile and shows match details when available.
- Swipe to mark roles as interesting or skip them, save jobs, and open the original application listing.
- Track saved roles and update their application status.

### Company news
- Loads current technology and company headlines through the backend RSS feed.
- Filter updates by hiring, funding, layoffs, and company; open the original article source.
- The landing page keeps the Mars environment and interactive news wall, with drag-to-spin, arrow controls, pause, and an All updates view.

### Profile and resume
- Create an account and set degree, graduation year, skills, locations, and job preferences.
- Upload PDF or DOCX resumes. Resume files are encrypted at rest and can be managed from Profile.
- Review job keywords, see matched and missing terms, and confirm any skill before it is added.
- With consent and a configured Gemini key, extract and tailor a resume while keeping the verified structure. Without Gemini, keyword matching remains available.
- Compare the source and proposed resume, then accept or reject the version. Accepted resumes can be exported as PDF or DOCX.

### Recruiter contacts and outreach
- Look up email addresses only on the job's official apply page and the same company's public careers/contact pages. Results include their source URL and fetch date, and require confirmation before saving.
- Add an email manually, or open Apollo's people search in a new tab. RecruitOS does not call Apollo APIs or scrape Apollo.
- Edit and save an email draft per job. Connect Gmail to attach a PDF and send after reviewing the recipient, subject, body, and attachment. If Gmail is not connected, open the draft in a mail app with a mailto link (without an attachment).
- Email sending requires a final click. RecruitOS does not send scheduled or bulk email.

## Technology

- Frontend: React, Vite, Tailwind CSS, Framer Motion, and Three.js.
- Backend: FastAPI with SQLite, authenticated API routes, and encrypted resume storage.
- Resume tailoring: Google Gemini through the Google Gen AI SDK (optional; configured on the backend).
- Email: Google OAuth and Gmail send scope (optional).

## Run locally

### 1. Configure the backend

From the repository root, in PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Open `backend/.env` and set `RESUME_ENCRYPTION_KEY` and `AUTH_SECRET_KEY`. Generate values with:

```powershell
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

`GEMINI_API_KEY` is optional. Set it to enable consent-based Gemini extraction and tailoring. Gmail sending also requires Google OAuth credentials in `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_OAUTH_REDIRECT_URI`.

Start the API from the `backend` directory:

```powershell
python -m uvicorn news_server:app --reload --port 8000
```

### 2. Start the frontend

In a second terminal, from the repository root:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`. The API health check is `http://127.0.0.1:8000/health`, and interactive API documentation is at `http://127.0.0.1:8000/docs`.

## Tests

Run backend tests from the repository root:

```powershell
python -m pytest backend/tests -q
```

## User-controlled actions

RecruitOS organizes job listings and helps prepare application materials. It does not automatically submit job applications or send messages without the user's confirmation. Contact lookup is limited to public company pages; no email addresses are guessed.
