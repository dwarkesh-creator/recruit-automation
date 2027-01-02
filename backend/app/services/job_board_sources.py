"""Read-only adapters for public company job-board APIs."""

from __future__ import annotations

from datetime import datetime, timezone
import html
import re
from typing import Any, Dict, List, Optional, Tuple

import httpx


def _to_iso_utc(raw: Any) -> Optional[str]:
    if raw is None or raw == "":
        return None
    try:
        if isinstance(raw, (int, float)):
            # Lever timestamps are in epoch milliseconds
            ts = raw / 1000.0 if raw > 1e11 else float(raw)
            return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()
        text = str(raw).strip()
        if not text:
            return None
        if text.endswith("Z"):
            text = text[:-1] + "+00:00"
        dt = datetime.fromisoformat(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat()
    except Exception:
        return None


class BoardFetchError(Exception):
    def __init__(self, message: str, *, board_valid: bool | None = None, kind: str = "request_failed"):
        super().__init__(message)
        self.board_valid = board_valid
        self.kind = kind


def _strip_html(value: Any) -> str:
    raw = html.unescape(str(value or ""))
    raw = re.sub(r"<(br|p|div|li|h[1-6])\b[^>]*>", "\n", raw, flags=re.IGNORECASE)
    raw = re.sub(r"<[^>]+>", " ", raw)
    raw = re.sub(r"[ \t]+", " ", raw)
    raw = re.sub(r"\n{3,}", "\n\n", raw)
    return raw.strip()


def _values(*values: Any) -> List[str]:
    result: List[str] = []
    for value in values:
        if isinstance(value, (list, tuple)):
            result.extend(str(item).strip() for item in value if item and str(item).strip())
        elif value and str(value).strip():
            result.append(str(value).strip())
    return list(dict.fromkeys(result))


def _standard_job(
    *,
    platform: str,
    board_id: str,
    external_id: Any,
    title: Any,
    locations: List[str],
    country_codes: List[str] | None = None,
    remote: bool = False,
    workplace_type: str | None = None,
    job_type: Any = None,
    description: Any = "",
    url: Any = "",
    salary_text: Any = None,
    listed: bool | None = None,
    posted_at: Any = None,
    department: Any = None,
) -> Dict[str, Any]:
    """Return the common adapter shape consumed by india_jobs.py."""
    desc = _strip_html(description)
    return {
        "source": platform,
        "board_id": board_id,
        "external_id": str(external_id or ""),
        "title": str(title or "").strip(),
        "locations": _values(locations),
        "country_codes": [str(code).strip().upper() for code in (country_codes or []) if code],
        "remote": bool(remote),
        "workplace_type": str(workplace_type or "").strip(),
        "job_type": str(job_type or "Full-time").strip(),
        "description": desc,
        "url": str(url or "").strip(),
        "salary_text": str(salary_text or "").strip() or None,
        "listed": listed,
        "posted_at": _to_iso_utc(posted_at),
        "department": str(department or "").strip() or None,
    }


async def _get_json(client: httpx.AsyncClient, url: str, board_id: str) -> Any:
    try:
        response = await client.get(url)
    except httpx.HTTPError as exc:
        raise BoardFetchError(f"Request failed: {type(exc).__name__}") from exc
    if response.status_code == 404:
        raise BoardFetchError("Board ID returned HTTP 404", board_valid=False, kind="invalid_board_id")
    if response.status_code >= 400:
        raise BoardFetchError(f"Board API returned HTTP {response.status_code}", kind="source_error")
    try:
        return response.json()
    except ValueError as exc:
        raise BoardFetchError("Board API returned invalid JSON", kind="invalid_response") from exc


def _require_jobs(payload: Any, key: str | None, board_id: str) -> List[Dict[str, Any]]:
    if key is None:
        jobs = payload
    else:
        jobs = payload.get(key) if isinstance(payload, dict) else None
    if not isinstance(jobs, list):
        raise BoardFetchError("Board ID returned an unexpected job-list response", board_valid=False, kind="invalid_board_response")
    return [job for job in jobs if isinstance(job, dict)]


async def fetch_greenhouse(client: httpx.AsyncClient, company: str, board_id: str) -> Tuple[int, List[Dict[str, Any]]]:
    payload = await _get_json(client, f"https://boards-api.greenhouse.io/v1/boards/{board_id}/jobs?content=true", board_id)
    jobs = _require_jobs(payload, "jobs", board_id)
    standardized = []
    for job in jobs:
        location = (job.get("location") or {}).get("name") if isinstance(job.get("location"), dict) else job.get("location")
        offices = [office.get("name", "") for office in job.get("offices", []) if isinstance(office, dict)]
        departments = [dept.get("name", "") for dept in job.get("departments", []) if isinstance(dept, dict)]
        metadata = job.get("metadata")
        employment_type = None
        if isinstance(metadata, list):
            for entry in metadata:
                if not isinstance(entry, dict):
                    continue
                name = str(entry.get("name") or "").strip().lower()
                if "employment" in name or "job type" in name or name == "type":
                    val = entry.get("value")
                    if isinstance(val, str) and val.strip():
                        employment_type = val.strip()
                        break
                    if isinstance(val, list) and val:
                        first = next((str(v).strip() for v in val if v and str(v).strip()), None)
                        if first:
                            employment_type = first
                            break
        elif isinstance(metadata, dict):
            employment_type = metadata.get("employment_type")
        standardized.append(_standard_job(
            platform="greenhouse", board_id=board_id, external_id=job.get("id"), title=job.get("title"),
            locations=_values(location, offices), description=job.get("content"), url=job.get("absolute_url"),
            job_type=employment_type,
            posted_at=job.get("first_published") or job.get("updated_at"),
            department=", ".join(filter(None, departments)),
        ))
    return len(jobs), standardized


async def fetch_lever(client: httpx.AsyncClient, company: str, board_id: str) -> Tuple[int, List[Dict[str, Any]]]:
    jobs: List[Dict[str, Any]] = []
    skip = 0
    page_size = 100
    while True:
        payload = await _get_json(
            client,
            f"https://api.lever.co/v0/postings/{board_id}?mode=json&skip={skip}&limit={page_size}",
            board_id,
        )
        page = _require_jobs(payload, None, board_id)
        jobs.extend(page)
        if len(page) < page_size:
            break
        skip += len(page)
    standardized = []
    for job in jobs:
        categories = job.get("categories") or {}
        locations = _values(categories.get("location"), categories.get("allLocations"), job.get("country"))
        workplace = str(job.get("workplaceType") or "").lower()
        description = "\n".join(filter(None, [
            job.get("descriptionPlain") or _strip_html(job.get("description")),
            *[f"{section.get('text', '')}\n{_strip_html(section.get('content', ''))}" for section in (job.get("lists") or []) if isinstance(section, dict)],
        ]))
        standardized.append(_standard_job(
            platform="lever", board_id=board_id, external_id=job.get("id"), title=job.get("text"),
            locations=locations, country_codes=[job.get("country")] if job.get("country") else [],
            remote=workplace in {"remote", "hybrid"}, workplace_type=workplace,
            job_type=categories.get("commitment"), description=description,
            url=job.get("applyUrl") or job.get("hostedUrl"), salary_text=job.get("salaryDescriptionPlain"),
            posted_at=job.get("createdAt"),
            department=categories.get("department") or categories.get("team"),
        ))
    return len(jobs), standardized


async def fetch_ashby(client: httpx.AsyncClient, company: str, board_id: str) -> Tuple[int, List[Dict[str, Any]]]:
    payload = await _get_json(client, f"https://api.ashbyhq.com/posting-api/job-board/{board_id}?includeCompensation=true", board_id)
    jobs = _require_jobs(payload, "jobs", board_id)
    standardized = []
    for job in jobs:
        secondary = job.get("secondaryLocations") or []
        secondary_names = []
        secondary_countries = []
        for location in secondary:
            if not isinstance(location, dict):
                continue
            secondary_names.append(location.get("location", ""))
            secondary_address = location.get("address") or {}
            secondary_names.extend([
                secondary_address.get("addressLocality", ""),
                secondary_address.get("addressRegion", ""),
                secondary_address.get("addressCountry", ""),
            ])
            if secondary_address.get("addressCountry"):
                secondary_countries.append(secondary_address["addressCountry"])
        address = job.get("address") or {}
        postal = address.get("postalAddress") or {}
        country = postal.get("addressCountry") or address.get("addressCountry")
        workplace = str(job.get("workplaceType") or "").lower()
        compensation = (job.get("compensation") or {}).get("compensationTierSummary")
        standardized.append(_standard_job(
            platform="ashby", board_id=board_id, external_id=job.get("id"), title=job.get("title"),
            locations=_values(job.get("location"), secondary_names, postal.get("addressLocality"), postal.get("addressRegion"), country),
            country_codes=([country] if country else []) + secondary_countries,
            remote=bool(job.get("isRemote")), workplace_type=workplace,
            job_type=job.get("employmentType"), description=job.get("descriptionHtml") or job.get("descriptionPlain"),
            url=job.get("applyUrl") or job.get("jobUrl"), salary_text=compensation, listed=job.get("isListed"),
            posted_at=job.get("publishedAt"),
            department=job.get("department"),
        ))
    return len(jobs), standardized


async def fetch_smartrecruiters(client: httpx.AsyncClient, company: str, board_id: str) -> Tuple[int, List[Dict[str, Any]]]:
    jobs: List[Dict[str, Any]] = []
    offset = 0
    page_size = 100
    while True:
        payload = await _get_json(
            client,
            f"https://api.smartrecruiters.com/v1/companies/{board_id}/postings?limit={page_size}&offset={offset}&destination=PUBLIC",
            board_id,
        )
        page = _require_jobs(payload, "content", board_id)
        jobs.extend(page)
        try:
            total_found = int(payload.get("totalFound"))
        except (TypeError, ValueError):
            total_found = None
        offset += len(page)
        if not page or len(page) < page_size or (total_found is not None and offset >= total_found):
            break
    standardized = []
    for job in jobs:
        location = job.get("location") or {}
        country = location.get("country") or ""
        workplace = "remote" if location.get("remote") else ""
        standardized.append(_standard_job(
            platform="smartrecruiters", board_id=board_id, external_id=job.get("id"), title=job.get("name"),
            locations=_values(location.get("city"), location.get("region"), country), country_codes=[country] if country else [],
            remote=bool(location.get("remote")), workplace_type=workplace,
            job_type=(job.get("typeOfEmployment") or {}).get("label") if isinstance(job.get("typeOfEmployment"), dict) else None,
            description=(job.get("jobAd") or {}).get("sections", {}).get("jobDescription", {}).get("text") if isinstance(job.get("jobAd"), dict) else "",
            url=job.get("ref") or f"https://jobs.smartrecruiters.com/{board_id}/{job.get('id')}",
            posted_at=job.get("releasedDate"),
            department=(job.get("department") or {}).get("label") if isinstance(job.get("department"), dict) else None,
        ))
    return len(jobs), standardized


FETCHERS = {
    "greenhouse": fetch_greenhouse,
    "lever": fetch_lever,
    "ashby": fetch_ashby,
    "smartrecruiters": fetch_smartrecruiters,
}
