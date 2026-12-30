"""
Resume Parser - Extract structured, truthful information from PDF/DOCX resumes.
Uses PyPDF2 for PDF and stdlib zipfile+xml (with optional python-docx) for DOCX.
Never fabricates missing fields or skills.
"""

import io
import re
from typing import Dict, List, Optional
import xml.etree.ElementTree as ET
import zipfile

try:
    import PyPDF2
except ImportError:
    PyPDF2 = None  # type: ignore

try:
    import docx  # type: ignore
except ImportError:
    docx = None  # type: ignore


CANONICAL_SKILLS = [
    ("Python", [r"python"]),
    ("Java", [r"java"]),
    ("JavaScript", [r"javascript", r"\bjs\b"]),
    ("TypeScript", [r"typescript", r"\bts\b"]),
    ("C++", [r"c\+\+"]),
    ("C#", [r"c#"]),
    ("C", [r"(?<![a-zA-Z+#])c(?![a-zA-Z+#])"]),
    ("Go", [r"golang", r"(?<![a-zA-Z])go(?=\s*[,/|;\n]|\s+programming|\s+developer|\s+engineer)"]),
    ("Rust", [r"rust"]),
    ("Kotlin", [r"kotlin"]),
    ("Swift", [r"swift"]),
    ("PHP", [r"php"]),
    ("Ruby", [r"ruby"]),
    ("Scala", [r"scala"]),
    ("HTML", [r"html5?"]),
    ("CSS", [r"css3?"]),
    ("React", [r"react\.?js", r"react"]),
    ("Next.js", [r"next\.?js"]),
    ("Angular", [r"angular"]),
    ("Vue.js", [r"vue\.?js", r"vue"]),
    ("Tailwind CSS", [r"tailwind(?:\s+css)?"]),
    ("Node.js", [r"node\.?js"]),
    ("Express.js", [r"express\.?js", r"express"]),
    ("Django", [r"django"]),
    ("Flask", [r"flask"]),
    ("FastAPI", [r"fastapi"]),
    ("Spring Boot", [r"spring\s+boot"]),
    ("GraphQL", [r"graphql"]),
    ("REST APIs", [r"rest(?:ful)?\s+apis?", r"rest\s+api"]),
    ("SQL", [r"sql"]),
    ("PostgreSQL", [r"postgresql", r"postgres"]),
    ("MySQL", [r"mysql"]),
    ("MongoDB", [r"mongodb"]),
    ("Redis", [r"redis"]),
    ("SQLite", [r"sqlite"]),
    ("Firebase", [r"firebase"]),
    ("AWS", [r"aws", r"amazon\s+web\s+services"]),
    ("Azure", [r"azure"]),
    ("GCP", [r"gcp", r"google\s+cloud"]),
    ("Docker", [r"docker"]),
    ("Kubernetes", [r"kubernetes", r"k8s"]),
    ("Terraform", [r"terraform"]),
    ("CI/CD", [r"ci/cd", r"github\s+actions", r"jenkins"]),
    ("Git", [r"git"]),
    ("Linux", [r"linux"]),
    ("Machine Learning", [r"machine\s+learning"]),
    ("Deep Learning", [r"deep\s+learning"]),
    ("Pandas", [r"pandas"]),
    ("NumPy", [r"numpy"]),
    ("PyTorch", [r"pytorch"]),
    ("TensorFlow", [r"tensorflow"]),
    ("Scikit-learn", [r"scikit-?learn"]),
    ("NLP", [r"\bnlp\b", r"natural\s+language\s+processing"]),
    ("Data Structures", [r"data\s+structures", r"\bdsa\b"]),
    ("Algorithms", [r"algorithms"]),
    ("System Design", [r"system\s+design"]),
    ("Microservices", [r"microservices"]),
    ("Android", [r"android"]),
    ("Flutter", [r"flutter"]),
    ("React Native", [r"react\s+native"]),
    ("Figma", [r"figma"]),
    ("Testing", [r"jest", r"pytest", r"cypress", r"selenium", r"unit\s+testing"]),
]

DEGREE_MAP = [
    (r"\bb\.?\s*tech\.?\b|\bbachelor\s+of\s+technology\b", "B.Tech"),
    (r"\bb\.?\s*e\.?\b|\bbachelor\s+of\s+engineering\b", "B.E."),
    (r"\bm\.?\s*tech\.?\b|\bmaster\s+of\s+technology\b", "M.Tech"),
    (r"\bb\.?\s*sc\.?\b|\bbachelor\s+of\s+science\b", "B.Sc"),
    (r"\bm\.?\s*sc\.?\b|\bmaster\s+of\s+science\b", "M.Sc"),
    (r"\bbca\b", "BCA"),
    (r"\bmca\b", "MCA"),
    (r"\bmba\b", "MBA"),
    (r"\bb\.?\s*com\.?\b", "B.Com"),
]

BRANCH_MAP = [
    (r"computer\s+science(?:\s*(?:&|and)\s*engineering)?|\bcse\b", "Computer Science"),
    (r"information\s+technology|\bit\s+engineering\b", "Information Technology"),
    (r"electronics\s*(?:&|and)\s*communication|\bece\b", "Electronics & Communication"),
    (r"electrical\s*(?:&|and)\s*electronics|\beee\b", "Electrical Engineering"),
    (r"artificial\s+intelligence|\bdata\s+science\b|\bai\s*(?:&|and)\s*ml\b", "AI & Data Science"),
    (r"mechanical\s+engineering", "Mechanical Engineering"),
    (r"civil\s+engineering", "Civil Engineering"),
]

SECTION_HEADERS = {
    "summary": re.compile(r"^(?:professional\s+)?(?:summary|objective|profile|about)\s*:?$", re.I),
    "experience": re.compile(r"^(?:work\s+)?(?:experience|internships?|employment|work\s+history)\s*:?$", re.I),
    "projects": re.compile(r"^(?:academic\s+|personal\s+|key\s+|selected\s+)?projects?\s*:?$", re.I),
    "education": re.compile(r"^(?:education|academic\s+background|academics)\s*:?$", re.I),
    "skills": re.compile(r"^(?:technical\s+)?(?:skills|technologies|tech\s+stack|core\s+competencies)\s*:?$", re.I),
    "other": re.compile(r"^(?:certifications?|achievements?|awards?|publications?|positions\s+of\s+responsibility|extracurricular|languages?|interests?|references?)\s*:?$", re.I),
}


class ResumeParser:
    """Parse resumes strictly from file contents (bytes or path)."""

    def parse_resume(self, file_path: str, file_type: str) -> Dict:
        with open(file_path, "rb") as fh:
            return self.parse_bytes(fh.read(), file_type)

    def parse_bytes(self, raw_bytes: bytes, file_type: str) -> Dict:
        ext = file_type.lower().lstrip(".")
        if ext == "pdf":
            text = self._extract_text_from_pdf_bytes(raw_bytes)
        elif ext == "docx":
            text = self._extract_text_from_docx_bytes(raw_bytes)
        else:
            raise ValueError(f"Unsupported file type: {file_type}")

        text = self._clean_text(text)
        sections = self._split_sections(text)

        return {
            "raw_text": text[:30000],
            "email": self._extract_email(text),
            "phone": self._extract_phone(text),
            "skills": self._extract_skills(text),
            "education": self._extract_education(text),
            "education_hints": self._extract_education_hints(text),
            "summary_lines": sections["summary"][:6],
            "experience": sections["experience"][:20],
            "projects": sections["projects"][:20],
            "links": self._extract_links(text),
        }

    def _clean_text(self, text: str) -> str:
        lines = []
        for raw in (text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n"):
            cleaned = re.sub(r"[ \t]+", " ", raw).strip()
            lines.append(cleaned)
        return "\n".join(lines).strip()

    def _extract_text_from_pdf_bytes(self, raw_bytes: bytes) -> str:
        if PyPDF2 is None:
            return ""
        chunks: List[str] = []
        try:
            reader = PyPDF2.PdfReader(io.BytesIO(raw_bytes))
            for page in reader.pages:
                page_txt = page.extract_text() or ""
                if page_txt:
                    chunks.append(page_txt)
        except Exception:
            return ""
        return "\n".join(chunks)

    def _extract_text_from_docx_bytes(self, raw_bytes: bytes) -> str:
        if docx is not None:
            try:
                doc = docx.Document(io.BytesIO(raw_bytes))
                return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
            except Exception:
                pass
        # Stdlib DOCX XML fallback (zero extra package required)
        try:
            with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
                xml_bytes = zf.read("word/document.xml")
            root = ET.fromstring(xml_bytes)
            ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
            lines: List[str] = []
            for p in root.findall(".//w:p", ns):
                parts = [t.text for t in p.findall(".//w:t", ns) if t.text]
                line = "".join(parts).strip()
                if line:
                    lines.append(line)
            return "\n".join(lines)
        except Exception:
            return ""

    def _split_sections(self, text: str) -> Dict[str, List[str]]:
        sections: Dict[str, List[str]] = {
            "summary": [],
            "experience": [],
            "projects": [],
            "education": [],
            "skills": [],
            "other": [],
        }
        current: Optional[str] = None
        for line in text.split("\n"):
            if not line:
                continue
            matched_header = None
            normalized = line.strip(" -–—:•|")
            for name, pattern in SECTION_HEADERS.items():
                if pattern.match(normalized):
                    matched_header = name
                    break
            if matched_header:
                current = matched_header
                continue
            if current and current in sections:
                # Strip bullet markers cleanly without changing wording
                bullet = re.sub(r"^[•●▪◦\-*–—]\s*", "", line).strip()
                if len(bullet) >= 4:
                    sections[current].append(bullet)
        return sections

    def _extract_email(self, text: str) -> Optional[str]:
        matches = re.findall(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b", text)
        return matches[0] if matches else None

    def _extract_phone(self, text: str) -> Optional[str]:
        for pattern in (r"\+91[-\s]?\d{10}", r"\+\d{1,3}[-\s]?\d{8,12}", r"\b\d{10}\b"):
            matches = re.findall(pattern, text)
            if matches:
                return matches[0]
        return None

    def _extract_skills(self, text: str) -> List[str]:
        text_lower = text.lower()
        found: List[str] = []
        seen = set()
        for canonical, patterns in CANONICAL_SKILLS:
            for pat in patterns:
                # Use explicit boundaries for normal word tokens
                regex = pat if pat.startswith(("(?<", r"\b")) else rf"\b{pat}\b"
                if re.search(regex, text_lower):
                    if canonical.lower() not in seen:
                        seen.add(canonical.lower())
                        found.append(canonical)
                    break
        return found

    def _extract_education_hints(self, text: str) -> Dict[str, Optional[object]]:
        degree = None
        for pat, label in DEGREE_MAP:
            if re.search(pat, text, re.IGNORECASE):
                degree = label
                break

        branch = None
        for pat, label in BRANCH_MAP:
            if re.search(pat, text, re.IGNORECASE):
                branch = label
                break

        cgpa = None
        cgpa_match = re.search(
            r"(?:cgpa|gpa|grade)\s*[:\-]?\s*(\d(?:\.\d{1,2})?)\s*(?:/\s*(?:10(?:\.0)?|4(?:\.0)?))?",
            text,
            re.IGNORECASE,
        )
        if cgpa_match:
            try:
                val = float(cgpa_match.group(1))
                if 0 < val <= 10:
                    cgpa = round(val, 2)
            except ValueError:
                pass

        grad_year = None
        years = [int(y) for y in re.findall(r"\b(202[0-9]|2030)\b", text)]
        if years:
            # Prefer graduation/expected year context if available
            grad_ctx = re.search(r"(?:graduat|expected|class\s+of|batch|pass\s*out)[^\n]{0,24}\b(202[0-9]|2030)\b", text, re.I)
            grad_year = int(grad_ctx.group(1)) if grad_ctx else max(years)

        return {
            "degree": degree,
            "specialization": branch,
            "cgpa": cgpa,
            "graduation_year": grad_year,
        }

    def _extract_education(self, text: str) -> List[Dict]:
        education = []
        for pat, label in DEGREE_MAP:
            match = re.search(pat, text, re.IGNORECASE)
            if match:
                start = max(0, match.start() - 60)
                end = min(len(text), match.end() + 100)
                education.append({"degree": label, "context": text[start:end].strip()})
        return education

    def _extract_links(self, text: str) -> Dict[str, Optional[str]]:
        links: Dict[str, Optional[str]] = {"linkedin": None, "github": None, "portfolio": None}
        li = re.search(r"linkedin\.com/in/[\w-]+", text, re.IGNORECASE)
        if li:
            links["linkedin"] = "https://" + li.group()
        gh = re.search(r"github\.com/[\w-]+", text, re.IGNORECASE)
        if gh:
            links["github"] = "https://" + gh.group()
        for url in re.findall(r"https?://[\w.-]+\.[a-z]{2,}/?[\w.-]*", text, re.IGNORECASE):
            if "linkedin" not in url.lower() and "github" not in url.lower():
                links["portfolio"] = url
                break
        return links
