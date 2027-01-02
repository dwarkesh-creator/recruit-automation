"""Public ATS job aggregation, India filtering, caching, and board diagnostics."""

import asyncio
from datetime import datetime, timezone
import json
import logging
from pathlib import Path
import re
import time
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from fastapi import APIRouter, Query
import httpx

from app.services.job_board_sources import BoardFetchError, FETCHERS
from app.services.resume.parser import ResumeParser
from app.services.tailoring import extract_recruiter_contact_from_post

india_jobs_router = APIRouter()
logger = logging.getLogger(__name__)

_INDIA_RE = re.compile(
    r"\b(india|bengaluru|bangalore|hyderabad|pune|mumbai|chennai|delhi|ncr|noida|"
    r"gurugram|gurgaon|kolkata|ahmedabad|kochi|jaipur|indore|chandigarh|coimbatore|"
    r"trivandrum|thiruvananthapuram|navi\s+mumbai|thane|pan[\s-]?india)\b",
    re.IGNORECASE,
)
_BOARD_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,120}$")
_CACHE_TTL_SEC = 3 * 60 * 60
_BOARD_CONFIG = Path(__file__).resolve().parents[1] / "config" / "job_boards.json"
_PUBLIC_LOGOS_DIR = Path(__file__).resolve().parents[3] / "frontend" / "public" / "logos"


def _resolve_local_logo(raw_logo: Any) -> Optional[str]:
    """Allow only safe local /logos/<filename> paths that exist on disk (no hotlinking, no 404s)."""
    if not raw_logo or not isinstance(raw_logo, str):
        return None
    candidate = raw_logo.strip()
    if not candidate.startswith("/logos/") or ".." in candidate:
        return None
    filename = candidate[len("/logos/"):]
    if not filename or "/" in filename or "\\" in filename:
        return None
    return candidate if (_PUBLIC_LOGOS_DIR / filename).is_file() else None

_cache_items: List[Dict[str, Any]] = []
_cache_by_board: Dict[str, List[Dict[str, Any]]] = {}
_cache_company_stats: List[Dict[str, Any]] = []
_cache_checked_at: float = 0.0
_cache_checked_iso: str = ""
_cache_data_iso: str = ""
_cache_lock = asyncio.Lock()
_parser = ResumeParser()


def _strip_html(raw: str) -> str:
    if not raw:
        return ""
    import html

    unescaped = html.unescape(raw)
    text = re.sub(r"<(br|p|div|li|h[1-6])\b[^>]*>", "\n", unescaped, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _clean_url(url: str) -> Optional[str]:
    if not url or not isinstance(url, str):
        return None
    try:
        parsed = urlparse(url.strip())
        if parsed.scheme in ("http", "https") and parsed.netloc:
            return url.strip()
    except Exception:
        pass
    return None


def _canonical_url(url: str) -> str:
    parsed = urlparse(url)
    query = [
        (key, value)
        for key, value in parse_qsl(parsed.query, keep_blank_values=True)
        if not key.lower().startswith("utm_") and key.lower() not in {"ref", "source", "gh_src"}
    ]
    return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), parsed.path.rstrip("/"), "", urlencode(query), ""))


def _make_badge(company: str) -> str:
    words = [word for word in re.split(r"\s+", company.strip()) if word]
    if len(words) >= 2:
        return (words[0][0] + words[1][0]).upper()
    return company[:2].upper() or "IN"


def _india_location(standard: Dict[str, Any]) -> Optional[str]:
    locations = [str(value).strip() for value in standard.get("locations", []) if value and str(value).strip()]
    countries = {str(value).strip().upper() for value in standard.get("country_codes", []) if value}
    india_locations = [location for location in locations if _INDIA_RE.search(location)]
    is_india_country = bool(countries & {"IN", "IND", "INDIA"})
    if not india_locations and not is_india_country:
        return None
    if india_locations:
        return ", ".join(dict.fromkeys(india_locations[:4]))
    place_names = [location for location in locations if not re.search(r"\b(remote|hybrid|on[ -]?site|anywhere)\b", location, re.I)]
    return ", ".join(dict.fromkeys([*place_names[:3], "India"])) or "India"


def _work_type(standard: Dict[str, Any]) -> str:
    workplace = str(standard.get("workplace_type") or "").lower().replace("_", "-")
    if "hybrid" in workplace:
        return "Hybrid"
    if "remote" in workplace or standard.get("remote") or any(
        re.search(r"\bremote\b", str(location), re.I) for location in standard.get("locations", [])
    ):
        return "Remote"
    if "onsite" in workplace or "on-site" in workplace:
        return "On-site"
    return "On-site"


def _build_job_record(standard: Dict[str, Any], company_name: str, location: str, logo: Optional[str] = None) -> Optional[Dict[str, Any]]:
    clean_url = _clean_url(standard.get("url") or "")
    title = str(standard.get("title") or "").strip()
    if not clean_url or not title:
        return None
    full_text = _strip_html(str(standard.get("description") or ""))
    external_id = str(standard.get("external_id") or _canonical_url(clean_url))
    source = str(standard.get("source") or "unknown")
    if not full_text:
        logger.warning("Job has empty description company=%s source=%s title=%s id=%s", company_name, source, title, external_id)
    extracted_skills = _parser._extract_skills(f"{title}\n{full_text}")[:8]
    recruiter_contact = extract_recruiter_contact_from_post(full_text, None)
    excerpt = re.sub(r"\s+", " ", full_text).strip()
    if len(excerpt) > 360:
        excerpt = excerpt[:357] + "..."
    job_type = re.sub(r"(?<=[a-z])(?=[A-Z])", " ", str(standard.get("job_type") or "Full-time"))
    job_type = re.sub(r"[_-]+", " ", job_type).strip().title() or "Full-time"
    return {
        "id": f"{source}-{standard.get('board_id')}-{external_id}",
        "job_id": f"{source}-{standard.get('board_id')}-{external_id}",
        "source": source,
        "job": {
            "id": external_id,
            "company_name": company_name,
            "title": title,
            "description": excerpt,
            "full_description": full_text[:12000],
            "location": location,
            "work_type": _work_type(standard),
            "job_type": job_type,
            "package_min": None,
            "package_max": None,
            "salary_text": standard.get("salary_text"),
            "required_skills": extracted_skills,
            "preferred_skills": [],
            "application_url": clean_url,
            "recruiter_contact": recruiter_contact,
            "experience_required": None,
            "posted_at": standard.get("posted_at"),
            "department": standard.get("department"),
            "badge": _make_badge(company_name),
            "logo": logo,
        },
    }


def _load_board_config() -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    try:
        raw_entries = json.loads(_BOARD_CONFIG.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        message = f"Could not read job board config: {type(exc).__name__}"
        logger.error("%s (%s)", message, _BOARD_CONFIG)
        return [], [{
            "company": "Job board config",
            "platform": "",
            "board_id": "",
            "board_valid": False,
            "status": "config_error",
            "fetched": 0,
            "kept": 0,
            "filtered": 0,
            "failure": message,
        }]
    if not isinstance(raw_entries, list):
        message = "Job board config must be a JSON list"
        return [], [{
            "company": "Job board config", "platform": "", "board_id": "", "board_valid": False,
            "status": "config_error", "fetched": 0, "kept": 0, "filtered": 0, "failure": message,
        }]

    configs: List[Dict[str, Any]] = []
    errors: List[Dict[str, Any]] = []
    seen: set[tuple[str, str]] = set()
    for index, item in enumerate(raw_entries, start=1):
        item = item if isinstance(item, dict) else {}
        company = str(item.get("name") or f"Config entry {index}").strip()
        platform = str(item.get("platform") or "").strip().lower()
        board_id = str(item.get("board_id") or "").strip()
        failure = None
        if not company:
            failure = "Company name is required"
        elif platform not in FETCHERS:
            failure = f"Unsupported platform: {platform or '(missing)'}"
        elif not _BOARD_ID_RE.fullmatch(board_id):
            failure = "Board ID is missing or has invalid characters"
        elif (platform, board_id.casefold()) in seen:
            failure = "Duplicate platform and board ID in config"
        if failure:
            errors.append({
                "company": company,
                "platform": platform,
                "board_id": board_id,
                "board_valid": False,
                "status": "config_error",
                "fetched": 0,
                "kept": 0,
                "filtered": 0,
                "failure": failure,
            })
            logger.error("Job board config failure for %s (%s/%s): %s", company, platform, board_id, failure)
            continue
        seen.add((platform, board_id.casefold()))
        configs.append({
            "name": company,
            "platform": platform,
            "board_id": board_id,
            "logo": _resolve_local_logo(item.get("logo")),
        })
    return configs, errors


def _board_key(config: Dict[str, Any]) -> str:
    return f"{config['platform']}:{config['board_id'].casefold()}"


def _empty_stats(config: Dict[str, Any], **extra: Any) -> Dict[str, Any]:
    return {
        "company": config["name"],
        "platform": config["platform"],
        "board_id": config["board_id"],
        "board_valid": None,
        "status": "pending",
        "fetched": 0,
        "kept": 0,
        "filtered": 0,
        "empty_descriptions": 0,
        "failure": None,
        "cache_used": False,
        **extra,
    }


def _normalize_standard_job(standard: Dict[str, Any], company_name: str, logo: Optional[str] = None) -> Optional[Dict[str, Any]]:
    if standard.get("listed") is False:
        return None
    location = _india_location(standard)
    if not location:
        return None
    return _build_job_record(standard, company_name, location, logo=logo)


async def _fetch_company(
    client: httpx.AsyncClient,
    config: Dict[str, Any],
    semaphore: asyncio.Semaphore,
) -> Tuple[Dict[str, Any], List[Dict[str, Any]]]:
    stats = _empty_stats(config)
    async with semaphore:
        try:
            fetched, standards = await FETCHERS[config["platform"]](client, config["name"], config["board_id"])
            records = [
                record
                for standard in standards
                if (record := _normalize_standard_job(standard, config["name"], logo=config.get("logo"))) is not None
            ]
            empty_descriptions = sum(not item["job"]["full_description"] for item in records)
            stats.update({"board_valid": True, "status": "ok", "fetched": fetched, "kept": len(records), "empty_descriptions": empty_descriptions})
            return stats, records
        except BoardFetchError as exc:
            stats.update({"board_valid": exc.board_valid, "status": exc.kind, "fetched": None, "filtered": None, "failure": str(exc)})
        except Exception as exc:
            stats.update({"status": "source_error", "fetched": None, "filtered": None, "failure": f"Unexpected adapter error: {type(exc).__name__}"})
        logger.warning("Job board fetch failed for %s (%s/%s): %s", config["name"], config["platform"], config["board_id"], stats["failure"])
    return stats, []


def _dedupe_and_interleave(
    configs: List[Dict[str, Any]],
    records_by_board: Dict[str, List[Dict[str, Any]]],
    stats_by_board: Dict[str, Dict[str, Any]],
) -> List[Dict[str, Any]]:
    ordered: List[Dict[str, Any]] = []
    seen_urls: set[str] = set()
    seen_roles: set[str] = set()
    final_counts: Dict[str, int] = {}
    max_len = max((len(records_by_board.get(_board_key(config), [])) for config in configs), default=0)
    for index in range(max_len):
        for config in configs:
            key = _board_key(config)
            company_records = records_by_board.get(key, [])
            if index >= len(company_records):
                continue
            item = company_records[index]
            job = item["job"]
            url_key = _canonical_url(job["application_url"])
            role_key = "|".join([
                re.sub(r"\s+", " ", str(job["company_name"]).strip().lower()),
                re.sub(r"\s+", " ", str(job["title"]).strip().lower()),
                re.sub(r"\s+", " ", str(job["location"]).strip().lower()),
            ])
            duplicate = url_key in seen_urls or role_key in seen_roles
            if duplicate:
                continue
            seen_urls.add(url_key)
            seen_roles.add(role_key)
            ordered.append(item)
            final_counts[key] = final_counts.get(key, 0) + 1
    for config in configs:
        key = _board_key(config)
        stats = stats_by_board.get(key)
        if not stats:
            continue
        stats["kept"] = final_counts.get(key, 0)
        if stats["status"] == "ok":
            stats["filtered"] = max(0, (stats["fetched"] or 0) - stats["kept"])
        else:
            stats["cache_used"] = bool(stats["kept"])
    return ordered


async def _refresh_cache() -> List[Dict[str, Any]]:
    global _cache_items, _cache_by_board, _cache_company_stats
    global _cache_checked_at, _cache_checked_iso, _cache_data_iso

    configs, config_errors = _load_board_config()
    headers = {"User-Agent": "RecruitOS-IndiaJobs/1.1 (+https://localhost)"}
    semaphore = asyncio.Semaphore(8)
    timeout = httpx.Timeout(connect=8.0, read=40.0, write=8.0, pool=10.0)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True, headers=headers) as client:
        results = await asyncio.gather(*(_fetch_company(client, config, semaphore) for config in configs))

    stats_by_board: Dict[str, Dict[str, Any]] = {}
    for config, (stats, records) in zip(configs, results):
        key = _board_key(config)
        stats_by_board[key] = stats
        if stats["status"] == "ok":
            _cache_by_board[key] = records
        else:
            stats["kept"] = len(_cache_by_board.get(key, []))
            stats["cache_used"] = bool(stats["kept"])

    active_keys = {_board_key(config) for config in configs}
    _cache_by_board = {key: value for key, value in _cache_by_board.items() if key in active_keys}
    for config in configs:
        stats = stats_by_board[_board_key(config)]
        stats["kept"] = len(_cache_by_board.get(_board_key(config), []))

    items = _dedupe_and_interleave(configs, _cache_by_board, stats_by_board)
    any_success = any(stats["status"] == "ok" for stats in stats_by_board.values())
    if any_success:
        _cache_items = items
        _cache_data_iso = datetime.now(timezone.utc).isoformat()
    _cache_company_stats = [stats_by_board[_board_key(config)] for config in configs] + config_errors
    _cache_checked_at = time.time()
    _cache_checked_iso = datetime.now(timezone.utc).isoformat()

    for stats in _cache_company_stats:
        logger.info(
            "Job board check company=%s platform=%s board_id=%s status=%s fetched=%s kept=%s filtered=%s failure=%s",
            stats["company"], stats["platform"], stats["board_id"], stats["status"],
            stats["fetched"], stats["kept"], stats["filtered"], stats["failure"],
        )
    return _cache_items


def clear_job_cache() -> None:
    """Discard cached postings before an explicit full re-fetch."""
    global _cache_items, _cache_by_board, _cache_company_stats
    global _cache_checked_at, _cache_checked_iso, _cache_data_iso
    _cache_items = []
    _cache_by_board = {}
    _cache_company_stats = []
    _cache_checked_at = 0.0
    _cache_checked_iso = ""
    _cache_data_iso = ""


async def periodic_job_refresh() -> None:
    """Refresh the in-memory board cache every three hours after the first request."""
    while True:
        await asyncio.sleep(_CACHE_TTL_SEC)
        try:
            async with _cache_lock:
                await _refresh_cache()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Scheduled India job refresh failed")


@india_jobs_router.get("/india")
async def get_india_jobs(
    limit: int = Query(60, ge=1, le=200),
    role: Optional[str] = Query(None),
    location: Optional[str] = Query(None),
    refresh: bool = Query(False),
):
    """Return public ATS postings for India, plus per-company board diagnostics."""
    async with _cache_lock:
        stale = (time.time() - _cache_checked_at) >= _CACHE_TTL_SEC or not _cache_checked_at
        if refresh or stale:
            if refresh:
                clear_job_cache()
            await _refresh_cache()
        items = list(_cache_items)
        company_stats = [dict(stats) for stats in _cache_company_stats]

    filtered = items
    if role and role.strip():
        query = role.strip().lower()
        filtered = [
            item for item in filtered
            if query in item["job"]["title"].lower()
            or any(query in str(skill).lower() for skill in item["job"]["required_skills"])
        ]
    if location and location.strip():
        query = location.strip().lower()
        filtered = [
            item for item in filtered
            if query in item["job"]["location"].lower() or query in item["job"]["work_type"].lower()
        ]

    return {
        "country": "India",
        "count": min(len(filtered), limit),
        "total_available": len(items),
        "fetched_at": _cache_checked_iso or datetime.now(timezone.utc).isoformat(),
        "data_updated_at": _cache_data_iso or None,
        "stale": not bool(_cache_data_iso)
        or (time.time() - _cache_checked_at) >= _CACHE_TTL_SEC
        or any(stats.get("status") != "ok" for stats in company_stats),
        "refresh_interval_seconds": _CACHE_TTL_SEC,
        "company_stats": company_stats,
        "items": filtered[:limit],
    }
