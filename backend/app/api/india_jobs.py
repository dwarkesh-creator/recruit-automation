"""
Live India-located job postings aggregator (Phase 2).
Fetches strictly from official, public, zero-key ATS JSON APIs (Greenhouse, Lever, Ashby, SmartRecruiters)
and filters strictly to roles whose location is in India.
- Zero scraping of career web pages
- Zero guessed recruiter contacts (extracted only if present inside the job post text)
- Zero layoffs or funding news
- In-memory TTL cache (10 min) so Discover loads quickly
"""

import asyncio
from datetime import datetime, timezone
import html
import re
import time
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from fastapi import APIRouter, Query
import httpx

from app.services.resume.parser import ResumeParser
from app.services.tailoring import extract_recruiter_contact_from_post

india_jobs_router = APIRouter()

_INDIA_RE = re.compile(
    r"\b(india|bengaluru|bangalore|hyderabad|pune|mumbai|chennai|delhi|ncr|noida|"
    r"gurugram|gurgaon|kolkata|ahmedabad|kochi|jaipur|indore|chandigarh|coimbatore|"
    r"trivandrum|thiruvananthapuram|navi\s+mumbai|thane|pan[\s-]?india)\b",
    re.IGNORECASE,
)

# Prefer tech/engineering/product/data roles for fresh grad & SWE discovery
_TECH_TITLE_RE = re.compile(
    r"\b(engineer|developer|software|sde|swe|frontend|front[\s-]?end|backend|back[\s-]?end|"
    r"full[\s-]?stack|data|ml|machine\s+learning|ai|devops|sre|cloud|security|qa|test|"
    r"android|ios|mobile|analyst|architect|platform|infrastructure|intern|graduate|trainee|python|java|react)\b",
    re.IGNORECASE,
)

# Verified public ATS boards with live India-located roles (probed 2026-12-29)
_BOARDS = [
    ("gh", "Razorpay", "razorpaysoftwareprivatelimited"),
    ("gh", "Groww", "groww"),
    ("gh", "Druva", "druva"),
    ("gh", "Stripe", "stripe"),
    ("gh", "Databricks", "databricks"),
    ("gh", "MongoDB", "mongodb"),
    ("gh", "Rubrik", "rubrik"),
    ("gh", "Okta", "okta"),
    ("gh", "Zscaler", "zscaler"),
    ("gh", "GitLab", "gitlab"),
    ("gh", "Twilio", "twilio"),
    ("gh", "Elastic", "elastic"),
    ("gh", "Harness", "harnessinc"),
    ("gh", "Datadog", "datadog"),
    ("gh", "Coinbase", "coinbase"),
    ("gh", "Airbnb", "airbnb"),
    ("gh", "Figma", "figma"),
    ("lever", "Paytm", "paytm"),
    ("lever", "Meesho", "meesho"),
    ("lever", "CRED", "cred"),
    ("ashby", "Sarvam AI", "sarvam"),
    ("sr", "Freshworks", "Freshworks"),
]

_CACHE_TTL_SEC = 600
_cache_items: List[Dict[str, Any]] = []
_cache_fetched_at: float = 0.0
_cache_iso: str = ""
_cache_lock = asyncio.Lock()
_parser = ResumeParser()


def _strip_html(raw: str) -> str:
    if not raw:
        return ""
    unescaped = html.unescape(raw)
    text = re.sub(r"<(br|p|div|li|h[1-6])[^>]*>", "\n", unescaped, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _clean_url(url: str) -> Optional[str]:
    if not url or not isinstance(url, str):
        return None
    u = url.strip()
    try:
        parsed = urlparse(u)
        if parsed.scheme in ("http", "https") and parsed.netloc:
            return u
    except Exception:
        return None
    return None


def _make_badge(company: str) -> str:
    words = [w for w in re.split(r"\s+", company.strip()) if w]
    if len(words) >= 2:
        return (words[0][0] + words[1][0]).upper()
    return company[:2].upper() or "IN"


def _infer_work_type(loc: str, title: str = "", remote_flag: Optional[bool] = None) -> str:
    combined = f"{loc} {title}".lower()
    if remote_flag is True or "remote" in combined:
        return "Remote"
    if "hybrid" in combined:
        return "Hybrid"
    return "On-site"


def _extract_india_location(raw_loc: str) -> str:
    clean = re.sub(r"\s+", " ", (raw_loc or "").strip())
    if not clean:
        return "India"
    # If multi-location separated by ; or |, keep only India entries
    parts = [p.strip() for p in re.split(r"[;|]", clean) if p.strip()]
    india_parts = [p for p in parts if _INDIA_RE.search(p)]
    if india_parts:
        return ", ".join(india_parts[:2])
    return clean


def _build_job_record(
    *,
    external_id: str,
    source: str,
    company_name: str,
    title: str,
    raw_location: str,
    url: str,
    full_text: str,
    work_type: Optional[str] = None,
    job_type: str = "Full-time",
    salary_text: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    clean_u = _clean_url(url)
    if not clean_u:
        return None
    if not _INDIA_RE.search(raw_location or ""):
        return None

    loc_label = _extract_india_location(raw_location)
    # Extract genuine skills strictly present inside the job description/title
    extracted_skills = _parser._extract_skills(f"{title}\n{full_text}")[:8]
    contact = extract_recruiter_contact_from_post(full_text, None)

    excerpt = re.sub(r"\s+", " ", full_text).strip()
    if len(excerpt) > 360:
        excerpt = excerpt[:357] + "..."

    return {
        "id": external_id,
        "job_id": external_id,
        "source": source,
        "job": {
            "id": external_id,
            "company_name": company_name,
            "title": title.strip(),
            "description": excerpt,
            "full_description": full_text[:12000],
            "location": loc_label,
            "work_type": work_type or _infer_work_type(loc_label, title),
            "job_type": job_type or "Full-time",
            "package_min": None,
            "package_max": None,
            "salary_text": salary_text or None,
            "required_skills": extracted_skills,
            "preferred_skills": [],
            "application_url": clean_u,
            "recruiter_contact": contact,
            "experience_required": None,
            "badge": _make_badge(company_name),
            "logo": None,
        },
    }


async def _fetch_greenhouse(client: httpx.AsyncClient, company: str, slug: str) -> List[Dict[str, Any]]:
    url = f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true"
    r = await client.get(url)
    if r.status_code != 200:
        return []
    jobs = r.json().get("jobs") or []
    out: List[Dict[str, Any]] = []
    # Cap per-company so feed stays diverse across companies
    tech_hits = [
        j for j in jobs
        if _INDIA_RE.search((j.get("location") or {}).get("name") or "")
        and _TECH_TITLE_RE.search(j.get("title") or "")
    ]
    for j in tech_hits[:6]:
        raw_loc = (j.get("location") or {}).get("name") or ""
        full_text = _strip_html(j.get("content") or "")
        rec = _build_job_record(
            external_id=f"gh-{slug}-{j.get('id')}",
            source="greenhouse",
            company_name=company,
            title=j.get("title") or "Software Engineer",
            raw_location=raw_loc,
            url=j.get("absolute_url") or "",
            full_text=full_text,
        )
        if rec:
            out.append(rec)
    return out


async def _fetch_lever(client: httpx.AsyncClient, company: str, slug: str) -> List[Dict[str, Any]]:
    url = f"https://api.lever.co/v0/postings/{slug}?mode=json"
    r = await client.get(url)
    if r.status_code != 200:
        return []
    jobs = r.json()
    if not isinstance(jobs, list):
        return []
    out: List[Dict[str, Any]] = []
    tech_hits = []
    for j in jobs:
        cats = j.get("categories") or {}
        loc_str = " ".join(
            [
                str(cats.get("location") or ""),
                " ".join(str(x) for x in (cats.get("allLocations") or [])),
            ]
        )
        if _INDIA_RE.search(loc_str) and _TECH_TITLE_RE.search(j.get("text") or ""):
            tech_hits.append((j, loc_str, cats))
    for j, loc_str, cats in tech_hits[:8]:
        desc_parts = [j.get("descriptionPlain") or _strip_html(j.get("description") or "")]
        for sec in j.get("lists") or []:
            desc_parts.append(str(sec.get("text") or ""))
            desc_parts.append(_strip_html(str(sec.get("content") or "")))
        full_text = "\n".join(p for p in desc_parts if p).strip()
        raw_loc = str(cats.get("location") or loc_str)
        wp = str(j.get("workplaceType") or "").lower()
        wtype = "Remote" if wp == "remote" else ("Hybrid" if wp == "hybrid" else ("On-site" if wp == "onsite" else None))
        rec = _build_job_record(
            external_id=f"lever-{slug}-{j.get('id')}",
            source="lever",
            company_name=company,
            title=j.get("text") or "Software Engineer",
            raw_location=raw_loc,
            url=j.get("hostedUrl") or j.get("applyUrl") or "",
            full_text=full_text,
            work_type=wtype,
            job_type=str(cats.get("commitment") or "Full-time"),
        )
        if rec:
            out.append(rec)
    return out


async def _fetch_ashby(client: httpx.AsyncClient, company: str, slug: str) -> List[Dict[str, Any]]:
    url = f"https://api.ashbyhq.com/posting-api/job-board/{slug}"
    r = await client.get(url)
    if r.status_code != 200:
        return []
    jobs = r.json().get("jobs") or []
    out: List[Dict[str, Any]] = []
    tech_hits = [
        j for j in jobs
        if _INDIA_RE.search(str(j.get("location") or ""))
        and _TECH_TITLE_RE.search(str(j.get("title") or ""))
    ]
    for j in tech_hits[:8]:
        full_text = _strip_html(j.get("descriptionPlain") or j.get("descriptionHtml") or "")
        rec = _build_job_record(
            external_id=f"ashby-{slug}-{j.get('id')}",
            source="ashby",
            company_name=company,
            title=j.get("title") or "Software Engineer",
            raw_location=str(j.get("location") or ""),
            url=j.get("jobUrl") or j.get("applyUrl") or "",
            full_text=full_text,
            work_type="Remote" if j.get("isRemote") else None,
            job_type=str(j.get("employmentType") or "Full-time").replace("_", " ").title(),
        )
        if rec:
            out.append(rec)
    return out


async def _fetch_smartrecruiters(client: httpx.AsyncClient, company: str, slug: str) -> List[Dict[str, Any]]:
    url = f"https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit=40"
    r = await client.get(url)
    if r.status_code != 200:
        return []
    jobs = r.json().get("content") or []
    out: List[Dict[str, Any]] = []
    for j in jobs:
        loc_obj = j.get("location") or {}
        country = str(loc_obj.get("country") or "")
        city = str(loc_obj.get("city") or "")
        raw_loc = ", ".join(p for p in [city, "India" if country.lower() == "in" else country] if p)
        if not _INDIA_RE.search(raw_loc):
            continue
        if not _TECH_TITLE_RE.search(j.get("name") or ""):
            continue
        pid = j.get("id")
        # SmartRecruiters public posting page URL
        job_url = f"https://jobs.smartrecruiters.com/{slug}/{pid}"
        dept = str((j.get("department") or {}).get("label") or "")
        rec = _build_job_record(
            external_id=f"sr-{slug}-{pid}",
            source="smartrecruiters",
            company_name=company,
            title=j.get("name") or "Software Engineer",
            raw_location=raw_loc,
            url=job_url,
            full_text=dept,
            work_type="Remote" if loc_obj.get("remote") else None,
        )
        if rec:
            out.append(rec)
        if len(out) >= 6:
            break
    return out


async def _fetch_one(client: httpx.AsyncClient, kind: str, company: str, slug: str) -> List[Dict[str, Any]]:
    try:
        if kind == "gh":
            return await _fetch_greenhouse(client, company, slug)
        if kind == "lever":
            return await _fetch_lever(client, company, slug)
        if kind == "ashby":
            return await _fetch_ashby(client, company, slug)
        if kind == "sr":
            return await _fetch_smartrecruiters(client, company, slug)
    except Exception:
        return []
    return []


async def _refresh_cache() -> List[Dict[str, Any]]:
    global _cache_items, _cache_fetched_at, _cache_iso
    headers = {"User-Agent": "RecruitOS-IndiaJobs/1.0"}
    async with httpx.AsyncClient(timeout=10, follow_redirects=True, headers=headers) as client:
        batches = await asyncio.gather(*(_fetch_one(client, *b) for b in _BOARDS))

    # Interleave across companies so users don't see 6 jobs from one company in a row
    interleaved: List[Dict[str, Any]] = []
    max_len = max((len(b) for b in batches), default=0)
    seen_urls = set()
    seen_ct = set()
    for i in range(max_len):
        for b in batches:
            if i >= len(b):
                continue
            item = b[i]
            j = item["job"]
            ukey = j["application_url"].split("?")[0].rstrip("/").lower()
            ctkey = f"{j['company_name'].lower()}|{j['title'].lower()}"
            if ukey in seen_urls or ctkey in seen_ct:
                continue
            seen_urls.add(ukey)
            seen_ct.add(ctkey)
            interleaved.append(item)

    if interleaved:
        _cache_items = interleaved
        _cache_fetched_at = time.time()
        _cache_iso = datetime.now(timezone.utc).isoformat()
    return _cache_items


@india_jobs_router.get("/india")
async def get_india_jobs(
    limit: int = Query(60, ge=1, le=200),
    role: Optional[str] = Query(None),
    location: Optional[str] = Query(None),
    refresh: bool = Query(False),
):
    """Return real open jobs located in India from official public ATS APIs."""
    async with _cache_lock:
        stale = (time.time() - _cache_fetched_at) > _CACHE_TTL_SEC or not _cache_items
        if refresh or stale:
            items = await _refresh_cache()
        else:
            items = _cache_items

    filtered = items
    if role and role.strip():
        rq = role.strip().lower()
        filtered = [
            it for it in filtered
            if rq in (it["job"]["title"] or "").lower()
            or any(rq in s.lower() for s in it["job"]["required_skills"])
        ]
    if location and location.strip():
        lq = location.strip().lower()
        filtered = [
            it for it in filtered
            if lq in (it["job"]["location"] or "").lower()
            or lq in (it["job"]["work_type"] or "").lower()
        ]

    return {
        "country": "India",
        "count": min(len(filtered), limit),
        "total_available": len(items),
        "fetched_at": _cache_iso or datetime.now(timezone.utc).isoformat(),
        "items": filtered[:limit],
    }
