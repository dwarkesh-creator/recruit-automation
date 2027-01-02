"""Safe, on-demand email lookup on explicitly configured company websites."""

import asyncio
import ipaddress
import re
import socket
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from typing import Dict, List, Optional, Set
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import httpx

COMPANY_DOMAINS = {
    "Google": "google.com", "Microsoft": "microsoft.com", "Amazon": "amazon.jobs",
    "Adobe": "adobe.com", "Salesforce": "salesforce.com", "Oracle": "oracle.com",
    "Cisco": "cisco.com", "SAP": "sap.com", "TCS": "tcs.com", "Infosys": "infosys.com",
    "Wipro": "wipro.com", "HCLTech": "hcltech.com", "Cognizant": "cognizant.com",
    "Accenture": "accenture.com", "Capgemini": "capgemini.com", "Tech Mahindra": "techmahindra.com",
    "Flipkart": "flipkart.com", "Razorpay": "razorpay.com", "PhonePe": "phonepe.com",
    "Paytm": "paytm.com", "Zomato": "zomato.com", "Swiggy": "swiggy.com", "Meesho": "meesho.com",
    "Zoho": "zoho.com", "JPMorgan Chase": "jpmorganchase.com", "Goldman Sachs": "goldmansachs.com",
    "Morgan Stanley": "morganstanley.com", "American Express": "americanexpress.com",
    "Deloitte": "deloitte.com", "EY": "ey.com", "KPMG": "kpmg.com", "PwC": "pwc.com",
    "ZS": "zs.com", "Qualcomm": "qualcomm.com", "Texas Instruments": "ti.com", "NVIDIA": "nvidia.com",
    "Intel": "intel.com", "Samsung": "samsung.com", "Siemens": "siemens.com", "L&T": "larsentoubro.com",
}

EMAIL_RE = re.compile(r"(?i)(?<![\w.+-])[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+")
SKIP_LOCAL = re.compile(r"(?:^|[._+-])(noreply|no-reply|privacy|support|abuse)(?:$|[._+-])", re.I)
INBOX_LOCAL = re.compile(r"^(?:careers?|hr|talent|recruit(?:ing|ment)?)(?:[._+-].*)?$", re.I)
_CACHE: Dict[str, tuple] = {}
_HOST_LAST_REQUEST: Dict[str, float] = {}
_LOCK = asyncio.Lock()
_CACHE_TTL = 86400
_MIN_HOST_INTERVAL = 1.0
_UA = "RecruitOSContactLookup/1.0 (+on-demand public-page lookup)"


class _VisibleText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: List[str] = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "template"):
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "template") and self.hidden:
            self.hidden -= 1

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def _validate_url(url: str, allowed_domain: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Only secure public company URLs are allowed.")
    if parsed.port not in (None, 443):
        raise ValueError("Non-standard URL ports are not allowed.")
    host = parsed.hostname.rstrip(".").lower()
    if host != allowed_domain and not host.endswith("." + allowed_domain):
        raise ValueError("URL is outside the configured company domain.")
    try:
        literal = ipaddress.ip_address(host)
        if not literal.is_global:
            raise ValueError("Private or reserved IP addresses are blocked.")
    except ValueError as exc:
        if "blocked" in str(exc):
            raise
        # Hostnames are resolved before each request, including every redirect.
    return url


async def _public_dns(host: str) -> None:
    try:
        records = await asyncio.get_running_loop().getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except OSError as exc:
        raise ValueError("Company host could not be resolved safely.") from exc
    if not records or any(not ipaddress.ip_address(record[4][0].split("%", 1)[0]).is_global for record in records):
        raise ValueError("Private or reserved IP addresses are blocked.")


async def _request(client: httpx.AsyncClient, url: str, domain: str) -> Optional[httpx.Response]:
    current = url
    for _ in range(6):
        _validate_url(current, domain)
        host = urlparse(current).hostname.lower()
        await _public_dns(host)
        async with _LOCK:
            delay = _MIN_HOST_INTERVAL - (time.monotonic() - _HOST_LAST_REQUEST.get(host, 0))
            if delay > 0:
                await asyncio.sleep(delay)
            _HOST_LAST_REQUEST[host] = time.monotonic()
        response = await client.get(current, follow_redirects=False)
        if response.is_redirect:
            location = response.headers.get("location")
            if not location:
                return None
            current = urljoin(current, location)
            continue
        return response
    raise ValueError("Too many redirects.")


async def find_recruiter_contacts(company: str, application_url: str) -> dict:
    domain = COMPANY_DOMAINS.get(company)
    if not domain:
        raise ValueError("Company does not have a verified public domain configured.")
    start = _validate_url(application_url, domain)
    cache_key = start
    cached = _CACHE.get(cache_key)
    if cached and time.monotonic() - cached[0] < _CACHE_TTL:
        return cached[1]

    origin = f"https://{domain}"
    candidate_urls = [start]
    for path in ("/careers", "/careers/contact", "/contact", "/contact-us"):
        candidate_urls.append(urljoin(origin, path))
    found: Dict[str, dict] = {}
    fetched_at = datetime.now(timezone.utc).isoformat()
    async with httpx.AsyncClient(timeout=httpx.Timeout(5.0, connect=3.0), headers={"User-Agent": _UA},
                                 follow_redirects=False, max_redirects=0) as client:
        robots_url = origin + "/robots.txt"
        robots_response = await _request(client, robots_url, domain)
        if robots_response is None or robots_response.status_code >= 500 or robots_response.status_code in (401, 403):
            raise ValueError("Could not verify robots.txt permission.")
        robots = RobotFileParser()
        robots.set_url(robots_url)
        robots.parse(robots_response.text.splitlines() if robots_response.status_code < 400 else [])
        pages = 0
        for page_url in dict.fromkeys(candidate_urls):
            if pages >= 5:
                break
            _validate_url(page_url, domain)
            if not robots.can_fetch(_UA, urlparse(page_url).path or "/"):
                continue
            response = await _request(client, page_url, domain)
            pages += 1
            if response is None or response.status_code != 200 or len(response.content) > 1_000_000:
                continue
            parser = _VisibleText()
            parser.feed(response.text)
            for match in EMAIL_RE.findall(" ".join(parser.parts)):
                email = match.strip(".,;:!?)]")
                local = email.split("@", 1)[0]
                if SKIP_LOCAL.search(local) or local.lower() in {"noreply", "no-reply", "privacy", "support", "abuse"}:
                    continue
                found.setdefault(email.lower(), {
                    "email": email,
                    "label": "recruiting inbox" if INBOX_LOCAL.match(local) else "named person",
                    "source_url": str(response.url),
                    "fetched_at": fetched_at,
                })
    result = {"items": list(found.values()), "fetched_at": fetched_at}
    _CACHE[cache_key] = (time.monotonic(), result)
    return result


def is_cached_contact_result(company: str, application_url: str, email: str, source_url: str, fetched_at: str) -> bool:
    """Ensure confirmation refers to an item this server actually returned recently."""
    domain = COMPANY_DOMAINS.get(company)
    if not domain:
        return False
    try:
        cache_key = _validate_url(application_url, domain)
    except (TypeError, ValueError):
        return False
    cached = _CACHE.get(cache_key)
    if not cached or time.monotonic() - cached[0] >= _CACHE_TTL:
        return False
    return any(
        item["email"].casefold() == email.casefold()
        and item["source_url"] == source_url
        and item["fetched_at"] == fetched_at
        for item in cached[1]["items"]
    )
