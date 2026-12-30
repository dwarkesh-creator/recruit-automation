"""
ATS Optimizer - Truthful ATS score calculation and DOCX generation.
No hardcoded placeholder names, degrees, or fabricated skills.
"""

from typing import Dict, List


class ATSOptimizer:
    def calculate_ats_score(self, parsed_resume: Dict, job_requirements: Dict = None) -> float:
        score = 0.0

        if parsed_resume.get("email"):
            score += 10
        if parsed_resume.get("phone"):
            score += 10

        skills = parsed_resume.get("skills", [])
        if len(skills) >= 5:
            score += 30
        elif len(skills) >= 3:
            score += 20
        elif len(skills) >= 1:
            score += 10

        if parsed_resume.get("education"):
            score += 20

        links = parsed_resume.get("links", {})
        if links.get("linkedin"):
            score += 5
        if links.get("github") or links.get("portfolio"):
            score += 5

        text_length = len(parsed_resume.get("raw_text", ""))
        if 500 <= text_length <= 6000:
            score += 10
        elif text_length > 200:
            score += 5

        if job_requirements and job_requirements.get("required_skills"):
            required = job_requirements["required_skills"]
            resume_skills_lower = {s.lower() for s in skills}
            hits = sum(1 for r in required if r.lower() in resume_skills_lower)
            score += (hits / len(required)) * 10
        else:
            score += 5

        return round(min(score, 100.0), 1)

    def suggest_improvements(self, parsed_resume: Dict, job: Dict) -> List[str]:
        suggestions: List[str] = []
        if not parsed_resume.get("email"):
            suggestions.append("Add a professional email address.")
        if not parsed_resume.get("phone"):
            suggestions.append("Add a contact phone number.")
        skills = parsed_resume.get("skills", [])
        if len(skills) < 5:
            suggestions.append("List all genuine technical skills you have worked with.")
        links = parsed_resume.get("links", {})
        if not links.get("linkedin"):
            suggestions.append("Add your LinkedIn profile URL if you have one.")
        text_length = len(parsed_resume.get("raw_text", ""))
        if text_length < 400:
            suggestions.append("Resume text is short — include project or internship bullet points.")
        if not suggestions:
            suggestions.append("Resume structure looks clean and readable for ATS parsers.")
        return suggestions
