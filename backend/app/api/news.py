"""
Real-Time Tech, Layoffs, Funding & Campus Hiring News API (Zero-Cost Live RSS Aggregator).
Strict verification:
- Hiring items only for verified job openings / campus drives (controversies & cancellations dropped).
- Funding items only with a real identifiable company name (no generic placeholders).
- Unrelated / off-topic articles dropped and duplicates removed.
"""

import asyncio
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
import hashlib
import re
import time
import xml.etree.ElementTree as ET
from typing import Dict, List, Optional

import httpx
from fastapi import APIRouter, Query

router = APIRouter()

CACHE_TTL_SECONDS = 180
_NEWS_CACHE: Dict[str, object] = {
    "timestamp": 0.0,
    "items": [],
}

RSS_FEEDS = [
    {
        "category": "hiring",
        "url": (
            "https://news.google.com/rss/search?"
            "q=(Google+OR+Amazon+OR+Microsoft+OR+Nvidia+OR+Qualcomm+OR+Atlassian+OR+Flipkart+OR+Swiggy+OR+Zomato+OR+TCS+OR+Infosys+OR+Wipro+OR+Accenture)"
            "+(hiring+OR+hires+OR+freshers+OR+campus+placement+OR+openings+OR+jobs+OR+graduates)+India"
            "&hl=en-IN&gl=IN&ceid=IN:en"
        ),
    },
    {
        "category": "hiring",
        "url": (
            "https://news.google.com/rss/search?"
            "q=(TCS+OR+Infosys+OR+Wipro+OR+HCLTech+OR+Cognizant+OR+Accenture+OR+Capgemini+OR+%22Tech+Mahindra%22)"
            "+(%22campus+drive%22+OR+%22campus+hiring%22+OR+freshers+OR+%22graduate+trainee%22+OR+%22off-campus%22+OR+internship)+India"
            "&hl=en-IN&gl=IN&ceid=IN:en"
        ),
    },
    {
        "category": "hiring",
        "url": (
            "https://news.google.com/rss/search?"
            "q=(Google+OR+Microsoft+OR+Amazon+OR+Adobe+OR+Salesforce+OR+Oracle+OR+Cisco+OR+SAP+OR+Flipkart+OR+Razorpay+OR+PhonePe+OR+Paytm+OR+Zomato+OR+Swiggy+OR+Meesho+OR+Zoho)"
            "+(internship+OR+%22graduate+program%22+OR+%22early+career%22+OR+freshers+OR+%22campus+recruitment%22+OR+%22entry+level+jobs%22)+India"
            "&hl=en-IN&gl=IN&ceid=IN:en"
        ),
    },
    {
        "category": "hiring",
        "url": (
            "https://news.google.com/rss/search?"
            "q=(Qualcomm+OR+%22Texas+Instruments%22+OR+NVIDIA+OR+Intel+OR+Samsung+OR+Siemens+OR+%22L%26T%22)"
            "+(hiring+OR+internship+OR+%22graduate+engineer+trainee%22+OR+campus+OR+freshers+OR+jobs)+India"
            "&hl=en-IN&gl=IN&ceid=IN:en"
        ),
    },
    {
        "category": "funding",
        "url": (
            "https://news.google.com/rss/search?"
            "q=(India+startup+OR+Bengaluru+startup+OR+Flipkart+OR+Razorpay+OR+Zepto+OR+Swiggy+OR+Zomato+OR+Meesho+OR+PhonePe+OR+CRED)"
            "+(funding+OR+raises+OR+seed+round+OR+Series+A+OR+Series+B+OR+valuation+OR+IPO)"
            "&hl=en-IN&gl=IN&ceid=IN:en"
        ),
    },
    {
        "category": "layoffs",
        "url": (
            "https://news.google.com/rss/search?"
            "q=(Amazon+OR+Google+OR+Microsoft+OR+Meta+OR+Oracle+OR+Flipkart+OR+Swiggy+OR+Zomato+OR+Paytm+OR+TCS+OR+Infosys+OR+Uber)"
            "+(layoffs+OR+layoff+OR+job+cuts+OR+restructuring+OR+buyouts)"
            "&hl=en-IN&gl=IN&ceid=IN:en"
        ),
    },
]

TRACKED_COMPANIES = [
    ("Google", ["google", "alphabet", "gemini", "deepmind"]),
    ("Amazon", ["amazon", "aws"]),
    ("Microsoft", ["microsoft", "azure"]),
    ("Nvidia", ["nvidia"]),
    ("Intel", ["intel"]),
    ("Qualcomm", ["qualcomm"]),
    ("Meta", ["meta", "facebook", "whatsapp"]),
    ("Apple", ["apple"]),
    ("Flipkart", ["flipkart"]),
    ("Swiggy", ["swiggy"]),
    ("Zomato", ["zomato", "blinkit", "eternal"]),
    ("Razorpay", ["razorpay"]),
    ("Zepto", ["zepto"]),
    ("PhonePe", ["phonepe"]),
    ("Paytm", ["paytm"]),
    ("Meesho", ["meesho"]),
    ("CRED", ["cred"]),
    ("Atlassian", ["atlassian"]),
    ("Uber", ["uber"]),
    ("TCS", ["tcs", "tata consultancy"]),
    ("Infosys", ["infosys"]),
    ("Wipro", ["wipro"]),
    ("HCLTech", ["hcl", "hcltech"]),
    ("Tech Mahindra", ["tech mahindra"]),
    ("Cognizant", ["cognizant"]),
    ("Accenture", ["accenture"]),
    ("Oracle", ["oracle"]),
    ("IBM", ["ibm"]),
    ("SAP", ["sap"]),
    ("Unmannd", ["unmannd"]),
    ("OpenAI", ["openai"]),
    ("Anthropic", ["anthropic"]),
]

LAYOFF_PATTERN = re.compile(
    r"\b(layoff|layoffs|laid off|job cut|job cuts|restructur|downsiz|buyout|exit offer|firing|cut jobs|workforce reduction|fired|cuts|pink slip|pink slips|shut down|shutdown|closes down|closure|visa curb|visa curbs|offshoring review|crackdown|fear ai is taking)\b",
    re.I,
)
AMOUNT_PATTERN = re.compile(
    r"(\$\s?\d+(?:\.\d+)?\s?(?:million|mn|m|billion|bn|b)|rs\.?\s?[\d,]+\s?(?:crore|cr|lakh)|₹\s?[\d,]+\s?(?:crore|cr|lakh)|\d+(?:\.\d+)?\s?(?:crore|cr))",
    re.I,
)
SERIES_PATTERN = re.compile(r"\b(pre-seed|seed|series\s+[a-f]|ipo|funding)\b", re.I)
HEADCOUNT_PATTERN = re.compile(
    r"\b(\d{1,3}(?:,\d{2,3})+|\d{2,5}\+?)\s+(?:new\s+)?(?:engineers?|freshers?|graduates?|employees?|jobs?|roles?|openings?|hires?|people|staff|talent|interns?|positions?|techies|developers?|chip\s+jobs?)\b",
    re.I,
)
NEGATIVE_OPPORTUNITY_PATTERN = re.compile(
    r"\b(pink slip|shut down|shutdown|crackdown|offshoring|scare|fear|worst|built what once|"
    r"revokes|revoked|retracts|retracted|withdraws|withdrawn|reversal|rescinds|rescinded|"
    r"cancels|canceled|cancelled|malpractice|cheating|outsmarting|not a job guarantee|isn't a job guarantee|"
    r"row reveals|iit row|controversy|dispute|uncertainty|game campus|question .+ over|"
    r"kajol|bollywood|best of aim|small-town india|"
    r"rice cake|mochi|recipe|restaurant|cricket|ipl\s+match|movie|box office|horoscope|weather)\b",
    re.I,
)
NON_HIRING_STORY_PATTERN = re.compile(
    r"\b("
    # Acquisitions, mergers, buyouts, exits
    r"acquir(?:e|es|ed|ing)|acquisition|merg(?:e|es|ed|ing|er)|takes?\s+over|takeover|"
    r"buys?\s+(?:out|(?:[a-z0-9-]+\s+){0,2}(?:startup|firm|company|stake))|bought\s+(?:out|by)|divest(?:s|ed|ing)?|spin[\s-]?off|"
    # Biographies, profiles, personal journeys, obituaries
    r"biography|bio\b|life\s+story|career\s+journey|net\s+worth|obituary|passes\s+away|passed\s+away|rip\b|"
    r"who\s+is\b|meet\s+the\s+(?:founder|ceo|engineer|man|woman|leader)|"
    r"inside\s+the\s+(?:life|rise|story)|from\s+intern\s+to\s+(?:ceo|vp|cto|director)|"
    r"how\s+[a-z][a-z\s.'-]{1,28}\s+(?:became|rose|built|climbed|went\s+from)|"
    r"(?:ex|former)[\s-](?:google|amazon|microsoft|meta|apple|nvidia|flipkart|tcs|infosys|wipro|uber|openai)\s+(?:engineer|exec|executive|employee|vp|manager|lead|staffer)|"
    # Commentary / opinion pieces mentioning hiring trends rather than announcements
    r"impact\s+on\s+hiring|jobs?\s+are\s+changing|not\s+disappearing|future\s+of\s+hiring|"
    r"state\s+of\s+hiring|hiring\s+trends?|why\s+companies?\s+aren'?t\s+hiring|"
    r"story\s+of\b|memoir|autobiography|profile\s*:"
    r")\b",
    re.I,
)
# Exclude single executive moves that aren't actual hiring/openings announcements
EXEC_MOVE_ONLY_PATTERN = re.compile(
    r"\b(appointed\s+as|names?\s+.{0,32}\s+as\s+(?:ceo|cfo|cto|coo|ciso|md|president|chairman|head|vp)|"
    r"steps?\s+down|resigns?|quits?|retires?|leaves?\s+for|poaches?\s+.{0,24}\s+(?:ceo|cto|exec|vp|chief)|"
    r"joins?\s+.{0,32}\s+as\s+(?:ceo|cfo|cto|coo|president|chairman|chief|md|partner))\b",
    re.I,
)
ACTUAL_HIRING_PATTERN = re.compile(
    r"\b(hiring|is\s+hiring|are\s+hiring|to\s+hire|plans?\s+to\s+hire|will\s+hire|eyes?\s+hiring|"
    r"ramp\s+up\s+hiring|boosts?\s+hiring|expands?\s+hiring|resumes?\s+hiring|hiring\s+spree|hiring\s+drive|"
    r"freshers?\s+(?:hiring|drive|jobs?|openings?|recruitment|onboarding)|hires?\s+\d|hired\s+\d|"
    r"campus\s+(?:placement|placements|drive|hiring|recruitment)|off[\s-]?campus\s+(?:drive|hiring|recruitment)|"
    r"job\s+openings?|new\s+openings?|vacancies|(?:opens?|launches?|announces?)\s+(?:\w+\s+){0,2}internships?|internships?\s+(?:open|program|drive|applications?|hiring|for)|"
    r"recruiting\s+(?:drive|freshers|engineers|graduates|talent|\d)|recruitment\s+drive|"
    r"walk[\s-]?in\s+(?:drive|interview)|graduate\s+(?:engineer\s+)?trainee|early\s+career\s+(?:hiring|program|roles?)|"
    r"sde[\s-]*1\s+(?:hiring|openings?|roles?)|software\s+engineer(?:s)?\s+(?:roles?|openings?|hiring))\b",
    re.I,
)
STOPWORDS = {
    "the", "a", "an", "to", "in", "of", "for", "and", "or", "on", "at", "by", "as",
    "is", "are", "with", "from", "its", "it", "this", "that", "who", "over", "after",
    "says", "report", "india", "indian", "tech", "startup", "startups",
}
BLOCKED_SOURCES = {"instagram", "facebook", "tiktok", "pinterest", "x", "twitter"}
GENERIC_LEAD_WORDS = {
    "india", "indian", "tech", "startup", "startups", "defence", "defense",
    "global", "how", "why", "what", "vegan", "fintech", "deeptech", "ai",
    "saas", "new", "top", "big", "major", "more", "fresh", "young", "climate",
    "health", "edtech", "agritech", "clean", "green", "local", "digital",
    "modern", "smart", "rapid", "early", "late", "this", "that", "these",
    "those", "some", "many", "several", "two", "three", "four", "five",
    "report", "reports", "exclusive", "breaking", "update", "analysis",
}


def _detect_company(title: str) -> Optional[str]:
    lower = title.lower()
    for label, keywords in TRACKED_COMPANIES:
        for kw in keywords:
            if re.search(rf"\b{re.escape(kw)}\b", lower):
                return label
    mid = re.search(
        r"\b(?:startup|maker|firm|platform|company|fintech|saas|ai\s+startup)\s+([A-Z][a-zA-Z0-9&.\-]{2,})\s+(?:raises|bags|secures|closes|eyes|plans|nabs|lands|hires|to\s+hire|recruits)\b",
        title,
    )
    if mid and mid.group(1).lower() not in GENERIC_LEAD_WORDS:
        return mid.group(1)
    lead = re.match(
        r"^([A-Z][a-zA-Z0-9&.\-]{2,})(?:\s+([A-Z][a-zA-Z0-9&.\-]{2,}))?\s+(?:raises|bags|secures|closes|announces|hires|is\s+hiring|to\s+hire|nabs|lands|eyes|plans\s+to\s+hire)\b",
        title,
    )
    if lead:
        first, second = lead.group(1), lead.group(2)
        if first.lower() not in GENERIC_LEAD_WORDS:
            if second and second.lower() not in GENERIC_LEAD_WORDS and second.lower() not in {"india", "tech", "raises", "hires"}:
                return f"{first} {second}"
            return first
    return None


def _classify_category(title: str) -> Optional[str]:
    if LAYOFF_PATTERN.search(title):
        return "layoffs"
    has_strong_funding = bool(
        re.search(
            r"\b(raises|raised|secures|bags|funding round|series\s+[a-f]|seed round|pre-seed|valuation|files\s+(?:for\s+)?ipo|ipo\s+filing|venture\s+fund|led\s+by|invests\s+\$|invests\s+rs|invests\s+₹|raised\s+\$|raised\s+rs|raised\s+₹|crore\s+round|million\s+round|billion\s+round)\b",
            title,
            re.I,
        )
    )
    is_non_hiring = bool(NON_HIRING_STORY_PATTERN.search(title))
    has_actual_hiring = bool(ACTUAL_HIRING_PATTERN.search(title))
    has_headcount_opening = bool(HEADCOUNT_PATTERN.search(title))
    is_exec_move_only = bool(EXEC_MOVE_ONLY_PATTERN.search(title)) and not has_headcount_opening

    if not is_non_hiring and not is_exec_move_only and (has_actual_hiring or (has_headcount_opening and re.search(r"\b(hire|hires|hiring|add|adds|adding|recruit|open|create|creates|onboard)\b", title, re.I))):
        return "hiring"
    if has_strong_funding and not re.search(r"\b(acquir(?:e|es|ed|ing)|acquisition|takeover)\b", title, re.I):
        return "funding"
    return None


def _compact_amount(raw: str) -> str:
    s = raw.strip()
    s = re.sub(r"\s*million\b", "M", s, flags=re.I)
    s = re.sub(r"\s*mn\b", "M", s, flags=re.I)
    s = re.sub(r"\s*billion\b", "B", s, flags=re.I)
    s = re.sub(r"\s*bn\b", "B", s, flags=re.I)
    s = re.sub(r"\s*crore\b", " Cr", s, flags=re.I)
    s = re.sub(r"^rs\.?\s*", "₹", s, flags=re.I)
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\$\s+", "$", s)
    return s


def _build_short_label(title: str, category: str) -> str:
    if category == "funding":
        amt = AMOUNT_PATTERN.search(title)
        rnd = SERIES_PATTERN.search(title)
        amt_str = _compact_amount(amt.group(1)) if amt else ""
        rnd_str = rnd.group(1).title() if rnd else "Funding"
        if amt_str and rnd_str.lower() != "funding":
            return f"{amt_str} {rnd_str}"
        if amt_str:
            return f"{amt_str} Raised"
        if "ipo" in title.lower():
            return "IPO Watch"
        return "Funding Round"
    if category == "hiring":
        hc = HEADCOUNT_PATTERN.search(title)
        if hc:
            num = hc.group(1)
            noun = hc.group(0).split()[-1].title()
            return f"{num} {'Openings' if noun.lower() in {'job', 'jobs'} else noun}"
        lower = title.lower()
        if "fresher" in lower or "graduate" in lower or "campus" in lower:
            return "Fresher Hiring"
        if "intern" in lower:
            return "Internships Open"
        if "chip" in lower or "semiconductor" in lower:
            return "Chip Eng Roles"
        return "Hiring Engineers"
    return "Workforce Update"


def _parse_pub_date(raw: Optional[str]) -> tuple[str, float]:
    if not raw:
        now = datetime.now(timezone.utc)
        return now.isoformat(), now.timestamp()
    try:
        dt = parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).isoformat(), dt.timestamp()
    except Exception:
        now = datetime.now(timezone.utc)
        return now.isoformat(), now.timestamp()


def _clean_title(raw_title: str, source_name: str) -> str:
    title = raw_title.strip()
    if source_name and title.endswith(f" - {source_name}"):
        title = title[: -(len(source_name) + 3)].strip()
    elif " - " in title:
        parts = title.rsplit(" - ", 1)
        if len(parts[1]) < 42:
            title = parts[0].strip()
    return title


def _title_tokens(title: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", title.lower())
    return {w for w in words if len(w) > 2 and w not in STOPWORDS}


def _is_similar_story(tokens: set[str], seen_token_sets: List[set[str]]) -> bool:
    if not tokens:
        return False
    for existing in seen_token_sets:
        overlap = len(tokens & existing)
        smaller = min(len(tokens), len(existing))
        if smaller > 0 and (overlap / smaller) >= 0.55:
            return True
    return False


async def _fetch_feed(client: httpx.AsyncClient, feed: dict) -> List[dict]:
    try:
        resp = await client.get(
            feed["url"],
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
                ),
                "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
                "Accept-Language": "en-IN,en;q=0.9",
            },
            follow_redirects=True,
        )
        if resp.status_code != 200:
            return []

        root = ET.fromstring(resp.text)
        items: List[dict] = []
        for elem in root.findall(".//item")[:24]:
            raw_title = (elem.findtext("title") or "").strip()
            link = (elem.findtext("link") or "").strip()
            pub_raw = elem.findtext("pubDate")
            source_el = elem.find("source")
            source_name = (source_el.text or "").strip() if source_el is not None else "Tech News"

            if not raw_title or not link or source_name.lower() in BLOCKED_SOURCES:
                continue

            clean_title = _clean_title(raw_title, source_name)
            if NEGATIVE_OPPORTUNITY_PATTERN.search(clean_title) and feed["category"] != "layoffs":
                continue
            category = _classify_category(clean_title)
            if not category:
                continue
            company = _detect_company(clean_title)
            if not company:
                continue

            published_at, ts = _parse_pub_date(pub_raw)
            short_label = _build_short_label(clean_title, category)
            item_id = hashlib.md5(clean_title.lower().encode("utf-8")).hexdigest()[:12]

            items.append(
                {
                    "id": item_id,
                    "title": clean_title,
                    "short_label": short_label,
                    "url": link,
                    "source": source_name or "Google News",
                    "company": company,
                    "category": category,
                    "published_at": published_at,
                    "timestamp": ts,
                }
            )
        return items
    except Exception:
        return []


async def get_live_news_items(force_refresh: bool = False) -> List[dict]:
    now = time.time()
    cached_items = _NEWS_CACHE.get("items") or []
    cached_at = float(_NEWS_CACHE.get("timestamp") or 0.0)

    if not force_refresh and cached_items and (now - cached_at) < CACHE_TTL_SECONDS:
        return cached_items  # type: ignore[return-value]

    async with httpx.AsyncClient(timeout=10.0) as client:
        results = await asyncio.gather(*[_fetch_feed(client, f) for f in RSS_FEEDS])

    all_raw = [item for batch in results for item in batch]
    all_raw.sort(key=lambda x: x["timestamp"], reverse=True)

    seen_tokens: List[set[str]] = []
    deduped: List[dict] = []
    for item in all_raw:
        tokens = _title_tokens(item["title"])
        if _is_similar_story(tokens, seen_tokens):
            continue
        seen_tokens.append(tokens)
        deduped.append(item)

    buckets: Dict[str, List[dict]] = {"hiring": [], "funding": [], "layoffs": []}
    for item in deduped:
        buckets.setdefault(item["category"], []).append(item)

    balanced: List[dict] = []
    max_len = max((len(v) for v in buckets.values()), default=0)
    for i in range(max_len):
        for cat in ("hiring", "funding", "layoffs"):
            if i < len(buckets[cat]):
                balanced.append(buckets[cat][i])

    cleaned = [{k: v for k, v in item.items() if k != "timestamp"} for item in balanced[:48]]
    if cleaned:
        _NEWS_CACHE["items"] = cleaned
        _NEWS_CACHE["timestamp"] = now
        return cleaned
    return cached_items  # type: ignore[return-value]


@router.get("/tech-india")
async def get_tech_india_news(
    category: str = Query("all", pattern="^(all|layoffs|funding|hiring|opportunities)$"),
    company: Optional[str] = Query(None, max_length=40),
    limit: int = Query(32, ge=1, le=48),
    refresh: bool = Query(False),
):
    items = await get_live_news_items(force_refresh=refresh)

    if category == "opportunities":
        items = [
            it
            for it in items
            if it["category"] in ("hiring", "funding")
            and not NEGATIVE_OPPORTUNITY_PATTERN.search(it["title"])
        ]
    elif category != "all":
        items = [it for it in items if it["category"] == category]

    if company and company.lower() != "all":
        q = company.lower().strip()
        items = [it for it in items if it["company"].lower() == q or q in it["title"].lower()]

    return {
        "provider": "RecruitOS FastAPI Live RSS",
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "total": len(items),
        "items": items[:limit],
    }
