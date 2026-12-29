"""
Resume Parser - Extract information from PDF/DOCX resumes
"""

import re
import PyPDF2
import docx
from typing import Dict, List, Optional
import spacy


class ResumeParser:
    """
    Parse resumes and extract structured information
    """
    
    def __init__(self):
        # Load spaCy model for NLP
        try:
            self.nlp = spacy.load("en_core_web_sm")
        except OSError:
            # If not installed, provide instructions
            print("spaCy model not found. Run: python -m spacy download en_core_web_sm")
            self.nlp = None
    
    def parse_resume(self, file_path: str, file_type: str) -> Dict:
        """
        Parse resume and extract structured data
        
        Args:
            file_path: Path to resume file
            file_type: 'pdf' or 'docx'
            
        Returns:
            Dict with parsed data
        """
        
        # Extract text
        if file_type == 'pdf':
            text = self._extract_text_from_pdf(file_path)
        elif file_type == 'docx':
            text = self._extract_text_from_docx(file_path)
        else:
            raise ValueError(f"Unsupported file type: {file_type}")
        
        # Parse structured information
        parsed_data = {
            "raw_text": text,
            "email": self._extract_email(text),
            "phone": self._extract_phone(text),
            "skills": self._extract_skills(text),
            "education": self._extract_education(text),
            "experience": self._extract_experience(text),
            "links": self._extract_links(text)
        }
        
        return parsed_data
    
    def _extract_text_from_pdf(self, file_path: str) -> str:
        """Extract text from PDF file"""
        text = ""
        try:
            with open(file_path, 'rb') as file:
                reader = PyPDF2.PdfReader(file)
                for page in reader.pages:
                    text += page.extract_text() + "\n"
        except Exception as e:
            print(f"Error extracting PDF: {e}")
        
        return text
    
    def _extract_text_from_docx(self, file_path: str) -> str:
        """Extract text from DOCX file"""
        text = ""
        try:
            doc = docx.Document(file_path)
            for paragraph in doc.paragraphs:
                text += paragraph.text + "\n"
        except Exception as e:
            print(f"Error extracting DOCX: {e}")
        
        return text
    
    def _extract_email(self, text: str) -> Optional[str]:
        """Extract email address from text"""
        email_pattern = r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b'
        matches = re.findall(email_pattern, text)
        return matches[0] if matches else None
    
    def _extract_phone(self, text: str) -> Optional[str]:
        """Extract phone number from text"""
        # Indian phone number patterns
        phone_patterns = [
            r'\+91[-\s]?\d{10}',
            r'\b\d{10}\b',
            r'\b\d{5}[-\s]?\d{5}\b'
        ]
        
        for pattern in phone_patterns:
            matches = re.findall(pattern, text)
            if matches:
                return matches[0]
        
        return None
    
    def _extract_skills(self, text: str) -> List[str]:
        """
        Extract skills from resume text
        Uses keyword matching against common skills
        """
        
        # Common technical skills for fresh graduates
        common_skills = [
            # Programming Languages
            "python", "java", "javascript", "c++", "c", "c#", "ruby", "php", "swift", "kotlin",
            "typescript", "go", "rust", "scala", "r",
            
            # Web Technologies
            "html", "css", "react", "angular", "vue", "node.js", "express", "django", "flask",
            "spring boot", "asp.net", "jquery", "bootstrap", "tailwind",
            
            # Databases
            "sql", "mysql", "postgresql", "mongodb", "redis", "oracle", "sqlite", "nosql",
            
            # Cloud & DevOps
            "aws", "azure", "gcp", "docker", "kubernetes", "jenkins", "git", "github", "gitlab",
            "ci/cd", "terraform",
            
            # Data Science & ML
            "machine learning", "deep learning", "data science", "pandas", "numpy", "tensorflow",
            "pytorch", "scikit-learn", "nlp", "computer vision",
            
            # Mobile
            "android", "ios", "react native", "flutter",
            
            # Other
            "rest api", "graphql", "microservices", "agile", "scrum", "linux", "testing",
            "data structures", "algorithms", "oop", "dsa"
        ]
        
        text_lower = text.lower()
        found_skills = []
        
        for skill in common_skills:
            # Use word boundaries to avoid partial matches
            if re.search(r'\b' + re.escape(skill) + r'\b', text_lower):
                found_skills.append(skill.title())
        
        return list(set(found_skills))  # Remove duplicates
    
    def _extract_education(self, text: str) -> List[Dict]:
        """
        Extract education information
        """
        education = []
        
        # Common degree patterns
        degree_patterns = [
            r'B\.?Tech\.?', r'B\.?E\.?', r'Bachelor of Technology',
            r'Bachelor of Engineering', r'BCA', r'MCA', r'M\.?Tech\.?',
            r'MBA', r'B\.?Sc\.?', r'M\.?Sc\.?', r'B\.?Com\.?', r'M\.?Com\.?'
        ]
        
        for pattern in degree_patterns:
            matches = re.finditer(pattern, text, re.IGNORECASE)
            for match in matches:
                # Extract context around the degree mention
                start = max(0, match.start() - 100)
                end = min(len(text), match.end() + 100)
                context = text[start:end]
                
                education.append({
                    "degree": match.group(),
                    "context": context.strip()
                })
        
        return education
    
    def _extract_experience(self, text: str) -> List[str]:
        """
        Extract experience/internship mentions
        """
        experience = []
        
        # Look for experience section
        experience_keywords = ["experience", "internship", "work history", "employment"]
        
        lines = text.split('\n')
        in_experience_section = False
        
        for line in lines:
            line_lower = line.lower()
            
            # Check if we're entering experience section
            if any(keyword in line_lower for keyword in experience_keywords):
                in_experience_section = True
                continue
            
            # Exit if we hit another section
            if in_experience_section and re.match(r'^[A-Z\s]{5,}$', line):
                in_experience_section = False
            
            # Collect experience lines
            if in_experience_section and line.strip():
                experience.append(line.strip())
        
        return experience
    
    def _extract_links(self, text: str) -> Dict[str, Optional[str]]:
        """Extract LinkedIn, GitHub, portfolio links"""
        
        links = {
            "linkedin": None,
            "github": None,
            "portfolio": None
        }
        
        # LinkedIn
        linkedin_pattern = r'linkedin\.com/in/[\w-]+'
        linkedin_match = re.search(linkedin_pattern, text, re.IGNORECASE)
        if linkedin_match:
            links["linkedin"] = "https://" + linkedin_match.group()
        
        # GitHub
        github_pattern = r'github\.com/[\w-]+'
        github_match = re.search(github_pattern, text, re.IGNORECASE)
        if github_match:
            links["github"] = "https://" + github_match.group()
        
        # Portfolio (generic URL pattern)
        url_pattern = r'https?://[\w\.-]+\.[a-z]{2,}/?[\w\.-]*'
        url_matches = re.findall(url_pattern, text, re.IGNORECASE)
        
        # Filter out LinkedIn and GitHub from generic URLs
        for url in url_matches:
            if 'linkedin' not in url.lower() and 'github' not in url.lower():
                links["portfolio"] = url
                break
        
        return links

# Improve project section extraction
# TODO: Extract GitHub links from projects
