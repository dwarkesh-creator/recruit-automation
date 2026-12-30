"""
Truthful resume tailoring & editable outreach draft builder (Phase 2).
Hard rules:
- Reorder and lightly polish ONLY what is genuinely true in the user's parsed resume & profile.
- NEVER add skills, tools, employers, or metrics the user does not have.
- Return recruiter contact ONLY if explicitly provided inside the job post itself.
"""

import re
from typing import Any, Dict, List, Optional, Tuple


_SKILL_ALIASES = {
    "js": "javascript",
    "ts": "typescript",
    "postgres": "postgresql",
    "psql": "postgresql",
    "k8s": "kubernetes",
    "reactjs": "react",
    "react.js": "react",
    "nodejs": "node.js",
    "nextjs": "next.js",
    "expressjs": "express.js",
    "vuejs": "vue.js",
    "aws": "amazon web services",
    "gcp": "google cloud",
    "ml": "machine learning",
    "dsa": "data structures",
    "restful": "rest apis",
    "rest api": "rest apis",
    "rest apis": "rest apis",
}

_STOP_EMAIL_PREFIXES = ("noreply@", "no-reply@", "donotreply@", "do-not-reply@", "privacy@", "legal@", "abuse@", "security@", "support@", "example@")


def _canon(token: str) -> str:
    clean = re.sub(r"\s+", " ", str(token or "").strip().lower())
    return _SKILL_ALIASES.get(clean, clean)


def _skill_matches(user_skill: str, job_skill: str) -> bool:
    u = _canon(user_skill)
    j = _canon(job_skill)
    if not u or not j:
        return False
    return u == j


def extract_recruiter_contact_from_post(job_text: str, explicit_email: Optional[str] = None) -> Optional[Dict[str, str]]:
    """
    Return recruiter contact ONLY if explicitly provided inside the job post itself.
    Never guesses (e.g. hr@company.com) and never scrapes external pages.
    """
    if explicit_email and re.match(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$", explicit_email.strip()):
        lower = explicit_email.strip().lower()
        if not lower.startswith(_STOP_EMAIL_PREFIXES):
            return {"email": explicit_email.strip(), "linkedin": "", "source": "job_post"}

    text = job_text or ""
    emails = re.findall(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", text)
    valid_email = ""
    for e in emails:
        el = e.lower()
        if el.startswith(_STOP_EMAIL_PREFIXES):
            continue
        if el.endswith((".png", ".jpg", ".svg", ".webp", "example.com")):
            continue
        valid_email = e
        break

    li_match = re.search(r"https?://(?:www\.)?linkedin\.com/in/[\w-]+/?", text, re.IGNORECASE)
    valid_linkedin = li_match.group(0) if li_match else ""

    if not valid_email and not valid_linkedin:
        return None
    return {"email": valid_email, "linkedin": valid_linkedin, "source": "job_post"}


def _light_polish(line: str) -> str:
    """Cleanup spacing/punctuation only — never invent tools, numbers, or claims."""
    cleaned = re.sub(r"\s+", " ", line.strip().lstrip("•-*–— "))
    if not cleaned:
        return ""
    if cleaned[0].islower():
        cleaned = cleaned[0].upper() + cleaned[1:]
    if cleaned[-1] not in ".!?":
        cleaned += "."
    return cleaned


def _score_bullet(bullet: str, keywords: List[str]) -> int:
    b_low = bullet.lower()
    score = 0
    for kw in keywords:
        if len(kw) < 2:
            continue
        if re.search(rf"(?<![a-zA-Z0-9]){re.escape(kw)}(?![a-zA-Z0-9])", b_low):
            score += 1
    return score


def _partition_and_reorder(items: List[str], matched_keywords: List[str]) -> Tuple[List[str], int]:
    scored = [(i, _score_bullet(line, matched_keywords), _light_polish(line)) for i, line in enumerate(items)]
    scored = [x for x in scored if x[2]]
    scored.sort(key=lambda x: (-x[1], x[0]))
    prioritized_count = sum(1 for x in scored if x[1] > 0)
    return [x[2] for x in scored], prioritized_count


def build_truthful_tailored_resume(
    profile: Dict[str, Any],
    parsed_resume: Dict[str, Any],
    job: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Build a tailored resume strictly from the candidate's real profile + uploaded resume.
    Reorders matched skills & relevant bullets first; NEVER adds missing skills.
    """
    user_skills: List[str] = list(profile.get("technical_skills") or [])
    if not user_skills:
        user_skills = list(parsed_resume.get("skills") or [])

    job_skills: List[str] = list(job.get("required_skills") or []) + list(job.get("preferred_skills") or [])
    title_words = [
        w.lower() for w in re.findall(r"[a-zA-Z0-9+#.]{3,}", job.get("title") or "")
        if w.lower() not in {"and", "the", "for", "with", "senior", "junior", "engineer", "developer", "role"}
    ]

    matched_skills = [s for s in user_skills if any(_skill_matches(s, js) for js in job_skills)]
    other_skills = [s for s in user_skills if s not in matched_skills]
    ordered_skills = matched_skills + other_skills

    keywords_for_bullets = list({k.lower() for k in matched_skills + [s for s in job_skills if any(_skill_matches(us, s) for us in user_skills)] + title_words})

    experience_lines, exp_hits = _partition_and_reorder(parsed_resume.get("experience") or [], keywords_for_bullets)
    project_lines, proj_hits = _partition_and_reorder(parsed_resume.get("projects") or [], keywords_for_bullets)
    summary_lines = [_light_polish(l) for l in (parsed_resume.get("summary_lines") or []) if _light_polish(l)]

    full_name = (profile.get("full_name") or "").strip() or "Candidate"
    email = (parsed_resume.get("email") or profile.get("email") or "").strip()
    phone = (parsed_resume.get("phone") or profile.get("phone") or "").strip()
    links = parsed_resume.get("links") or {}
    contact_parts = [p for p in [email, phone, links.get("linkedin"), links.get("github")] if p]

    degree = (profile.get("degree") or "").strip()
    branch = (profile.get("specialization") or "").strip()
    grad_year = profile.get("graduation_year")
    cgpa = profile.get("cgpa")

    edu_parts = [p for p in [degree, branch] if p]
    edu_line = " — ".join(edu_parts)
    if grad_year:
        edu_line = f"{edu_line} (Class of {grad_year})" if edu_line else f"Class of {grad_year}"
    if cgpa not in (None, ""):
        edu_line = f"{edu_line} | CGPA: {cgpa}" if edu_line else f"CGPA: {cgpa}"

    # Render clean plain-text tailored resume (only non-empty real sections)
    lines: List[str] = [full_name]
    if contact_parts:
        lines.append(" | ".join(contact_parts))
    lines.append("")

    if summary_lines:
        lines.append("SUMMARY")
        lines.extend(summary_lines[:3])
        lines.append("")

    if ordered_skills:
        lines.append("SKILLS (Matched to role listed first)")
        lines.append(", ".join(ordered_skills))
        lines.append("")

    if experience_lines:
        lines.append("EXPERIENCE (Reordered for relevance)")
        for b in experience_lines[:8]:
            lines.append(f"- {b}")
        lines.append("")

    if project_lines:
        lines.append("PROJECTS (Reordered for relevance)")
        for b in project_lines[:8]:
            lines.append(f"- {b}")
        lines.append("")

    if edu_line:
        lines.append("EDUCATION")
        lines.append(edu_line)
        lines.append("")

    # Build editable outreach drafts strictly from real facts
    company = (job.get("company_name") or "your team").strip()
    role = (job.get("title") or "the open role").strip()
    top_matched = matched_skills[:4]
    skill_phrase = ", ".join(top_matched) if top_matched else (", ".join(ordered_skills[:4]) if ordered_skills else "my software background")
    edu_phrase = f"{degree}{f' in {branch}' if branch else ''}" if degree else ""
    year_phrase = f" ({grad_year})" if grad_year else ""
    intro_line = f"I'm {full_name}" + (f", a {edu_phrase}{year_phrase} candidate" if edu_phrase else "") + f" interested in the {role} opening at {company}."

    email_subject = f"Application: {role} — {full_name}"
    email_body = "\n".join(
        [
            f"Hi {company} Hiring Team,",
            "",
            intro_line,
            f"My profile directly includes {skill_phrase}, which aligns with this role.",
            "I've attached my resume and applied through your official listing (or am happy to share more context).",
            "",
            "Best regards,",
            full_name,
            *([email] if email else []),
        ]
    )

    li_short = (
        f"Hi! I'm {full_name}. I saw the {role} role at {company} and applied via your official post. "
        f"I work with {skill_phrase} and would love to connect."
    )[:295]

    li_long = "\n".join(
        [
            f"Hi {company} team,",
            "",
            intro_line,
            f"Skills from my resume relevant here: {skill_phrase}.",
            "Thank you for your time — happy to send my resume or answer any quick questions.",
            "",
            f"— {full_name}",
        ]
    )

    return {
        "has_resume": True,
        "truth_guarantee": "Reordered from your uploaded resume and profile. Zero skills, employers, or metrics added.",
        "skills_added": [],
        "matched_skills": matched_skills,
        "other_skills": other_skills,
        "experience_reordered_count": exp_hits,
        "projects_reordered_count": proj_hits,
        "plain_text": "\n".join(lines).strip(),
        "drafts": {
            "email_subject": email_subject,
            "email_body": email_body,
            "linkedin_short": li_short,
            "linkedin_message": li_long,
        },
        "recruiter_contact": extract_recruiter_contact_from_post(
            job.get("full_description") or job.get("description") or "",
            job.get("recruiter_email"),
        ),
    }
