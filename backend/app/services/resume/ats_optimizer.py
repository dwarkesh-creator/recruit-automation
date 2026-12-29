"""
ATS Optimizer - Optimize resume formatting and content for ATS systems
"""

from typing import Dict, List, Tuple
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
import re


class ATSOptimizer:
    """
    Optimize resumes for Applicant Tracking Systems (ATS)
    """
    
    def calculate_ats_score(self, parsed_resume: Dict, job_requirements: Dict = None) -> float:
        """
        Calculate ATS compatibility score (0-100)
        
        Factors:
        - Proper formatting
        - Keyword presence
        - Contact information
        - Section headers
        - File format compatibility
        """
        
        score = 0.0
        max_score = 100.0
        
        # Contact Information (20 points)
        if parsed_resume.get("email"):
            score += 10
        if parsed_resume.get("phone"):
            score += 10
        
        # Skills Section (30 points)
        skills = parsed_resume.get("skills", [])
        if len(skills) >= 5:
            score += 30
        elif len(skills) >= 3:
            score += 20
        elif len(skills) >= 1:
            score += 10
        
        # Education Section (20 points)
        education = parsed_resume.get("education", [])
        if len(education) >= 1:
            score += 20
        
        # Professional Links (10 points)
        links = parsed_resume.get("links", {})
        if links.get("linkedin"):
            score += 5
        if links.get("github") or links.get("portfolio"):
            score += 5
        
        # Resume Length (10 points) - should be substantial but not too long
        text_length = len(parsed_resume.get("raw_text", ""))
        if 500 <= text_length <= 3000:
            score += 10
        elif text_length > 300:
            score += 5
        
        # Keyword Matching (10 points) - if job provided
        if job_requirements:
            keyword_score = self._calculate_keyword_match(parsed_resume, job_requirements)
            score += keyword_score * 10
        else:
            score += 5  # Neutral if no job provided
        
        return min(score, max_score)
    
    def _calculate_keyword_match(self, resume: Dict, job: Dict) -> float:
        """
        Calculate keyword match ratio (0-1)
        """
        resume_text = resume.get("raw_text", "").lower()
        required_skills = job.get("required_skills", [])
        
        if not required_skills:
            return 0.5  # Neutral
        
        matches = sum(1 for skill in required_skills if skill.lower() in resume_text)
        return matches / len(required_skills)
    
    def optimize_resume_format(
        self,
        parsed_resume: Dict,
        job: Dict,
        output_path: str
    ) -> str:
        """
        Generate an ATS-optimized DOCX resume
        
        Returns path to optimized resume
        """
        
        doc = Document()
        
        # Set default font
        style = doc.styles['Normal']
        font = style.font
        font.name = 'Calibri'
        font.size = Pt(11)
        
        # Header - Contact Information
        self._add_header(doc, parsed_resume)
        
        # Professional Summary (if available)
        # self._add_summary(doc, parsed_resume)
        
        # Skills Section
        self._add_skills_section(doc, parsed_resume, job)
        
        # Education Section
        self._add_education_section(doc, parsed_resume)
        
        # Experience Section (if any)
        experience = parsed_resume.get("experience", [])
        if experience:
            self._add_experience_section(doc, experience)
        
        # Projects (can be extracted or added manually)
        # self._add_projects_section(doc, parsed_resume)
        
        # Save document
        doc.save(output_path)
        
        return output_path
    
    def _add_header(self, doc: Document, resume: Dict):
        """Add contact information header"""
        
        # Name (centered, larger font)
        name_para = doc.add_paragraph()
        name_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        name_run = name_para.add_run("CANDIDATE NAME")  # Should extract from resume
        name_run.font.size = Pt(16)
        name_run.font.bold = True
        
        # Contact info (centered)
        contact_para = doc.add_paragraph()
        contact_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
        
        contact_parts = []
        if resume.get("email"):
            contact_parts.append(resume["email"])
        if resume.get("phone"):
            contact_parts.append(resume["phone"])
        
        links = resume.get("links", {})
        if links.get("linkedin"):
            contact_parts.append(links["linkedin"])
        
        contact_para.add_run(" | ".join(contact_parts))
        
        doc.add_paragraph()  # Spacing
    
    def _add_skills_section(self, doc: Document, resume: Dict, job: Dict):
        """Add optimized skills section with job-relevant keywords"""
        
        heading = doc.add_paragraph()
        heading_run = heading.add_run("TECHNICAL SKILLS")
        heading_run.font.bold = True
        heading_run.font.size = Pt(12)
        
        skills = resume.get("skills", [])
        job_skills = job.get("required_skills", []) + job.get("preferred_skills", [])
        
        # Prioritize skills that match job requirements
        prioritized_skills = []
        other_skills = []
        
        for skill in skills:
            if any(job_skill.lower() == skill.lower() for job_skill in job_skills):
                prioritized_skills.append(skill)
            else:
                other_skills.append(skill)
        
        all_skills = prioritized_skills + other_skills
        
        if all_skills:
            skills_para = doc.add_paragraph()
            skills_para.add_run(", ".join(all_skills))
        
        doc.add_paragraph()  # Spacing
    
    def _add_education_section(self, doc: Document, resume: Dict):
        """Add education section"""
        
        heading = doc.add_paragraph()
        heading_run = heading.add_run("EDUCATION")
        heading_run.font.bold = True
        heading_run.font.size = Pt(12)
        
        education = resume.get("education", [])
        
        if education:
            for edu in education:
                edu_para = doc.add_paragraph()
                edu_para.add_run(edu.get("degree", "Degree"))
                edu_para.add_run("\n" + edu.get("context", "")[:200])  # Limit context
        else:
            # Placeholder
            doc.add_paragraph("Bachelor of Technology - Computer Science")
        
        doc.add_paragraph()  # Spacing
    
    def _add_experience_section(self, doc: Document, experience: List[str]):
        """Add experience/internship section"""
        
        heading = doc.add_paragraph()
        heading_run = heading.add_run("EXPERIENCE")
        heading_run.font.bold = True
        heading_run.font.size = Pt(12)
        
        for exp in experience[:5]:  # Limit to top 5 entries
            doc.add_paragraph(exp, style='List Bullet')
        
        doc.add_paragraph()  # Spacing
    
    def suggest_improvements(self, parsed_resume: Dict, job: Dict) -> List[str]:
        """
        Suggest specific improvements for ATS optimization
        """
        
        suggestions = []
        
        # Check contact info
        if not parsed_resume.get("email"):
            suggestions.append("Add a professional email address")
        if not parsed_resume.get("phone"):
            suggestions.append("Add a phone number")
        
        # Check skills
        skills = parsed_resume.get("skills", [])
        required_skills = job.get("required_skills", [])
        
        missing_skills = [
            skill for skill in required_skills
            if skill.lower() not in [s.lower() for s in skills]
        ]
        
        if missing_skills:
            suggestions.append(f"Add these job-required skills if you have them: {', '.join(missing_skills[:5])}")
        
        # Check formatting
        if len(skills) < 5:
            suggestions.append("Add more relevant technical skills (aim for 8-12)")
        
        # Check professional links
        links = parsed_resume.get("links", {})
        if not links.get("linkedin"):
            suggestions.append("Add LinkedIn profile URL")
        
        # Length check
        text_length = len(parsed_resume.get("raw_text", ""))
        if text_length < 500:
            suggestions.append("Resume is too short - add more details about projects and experience")
        elif text_length > 3000:
            suggestions.append("Resume is too long - keep it concise (1-2 pages)")
        
        # Keywords
        resume_text = parsed_resume.get("raw_text", "").lower()
        job_title_words = job.get("title", "").lower().split()
        
        title_keyword_present = any(word in resume_text for word in job_title_words if len(word) > 3)
        if not title_keyword_present:
            suggestions.append(f"Include keywords from job title: {job.get('title')}")
        
        if not suggestions:
            suggestions.append("Your resume looks ATS-friendly!")
        
        return suggestions

# Add ATS keyword density calculation
# TARGET_DENSITY = 0.02  # 2%
