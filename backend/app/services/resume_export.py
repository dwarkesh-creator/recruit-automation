"""Single-column, text-only ATS resume exports."""

from collections import Counter
from html import escape
import io
import re
import statistics
from pathlib import Path
from typing import Any, Dict, List, Optional

from docx import Document
from docx.enum.text import WD_TAB_ALIGNMENT
from docx.shared import Inches, Pt
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Flowable, HRFlowable, KeepTogether, Paragraph, SimpleDocTemplate
import pdfplumber

from app.services.resume.parser import ResumeParser
from app.services.resume_tailoring import _NUMBER_RE
from app.services.resume_structure import SECTION_ORDER, ResumeStructure

_HEADINGS = {"SUMMARY", "SKILLS", "EXPERIENCE", "PROJECTS", "EDUCATION", "CERTIFICATIONS", "ACHIEVEMENTS", "ADDITIONAL INFORMATION"}


def measure_reference_style(reference_bytes: Optional[bytes] = None) -> Dict[str, Any]:
    if reference_bytes is None:
        project_root = Path(__file__).resolve().parents[3]
        candidates = [project_root / "reference_resume.pdf", project_root / "refrence resume.pdf"]
        reference_path = next((path for path in candidates if path.is_file()), None)
        if reference_path is not None:
            reference_bytes = reference_path.read_bytes()
    if reference_bytes:
        try:
            with pdfplumber.open(io.BytesIO(reference_bytes)) as reference:
                page = reference.pages[0]
                chars = [char for char in page.chars if str(char.get("text", "")).strip()]
                lines = page.extract_text_lines(layout=False) or []
                sizes = Counter(round(float(char.get("size") or 0), 1) for char in chars)
                body_size = sizes.most_common(1)[0][0] if sizes else 10.0
                name_size = max(sizes) if sizes else 24.8
                heading_sizes = [size for size, count in sizes.items() if body_size < size < name_size and count >= 8]
                tops = sorted(float(line.get("top", 0)) for line in lines)
                gaps = [b - a for a, b in zip(tops, tops[1:]) if 7 <= b - a <= 24]
                return {
                    "page_size": (float(page.width), float(page.height)),
                    "left_margin": min(float(line.get("x0", 32)) for line in lines) if lines else 32.4,
                    "right_margin": float(page.width) - max(float(line.get("x1", page.width - 32)) for line in lines) if lines else 32.4,
                    "top_margin": min(tops) if tops else 24.5,
                    "body_size": body_size,
                    "heading_size": max(heading_sizes) if heading_sizes else 12.0,
                    "name_size": name_size,
                    "leading": statistics.median(gaps) if gaps else 12.0,
                    "rule_count": len(page.lines),
                    "rule_width": max((float(line.get("linewidth") or 0.4) for line in page.lines), default=0.4),
                }
        except Exception:
            pass
    return {"page_size": A4, "left_margin": 32.4, "right_margin": 32.4, "top_margin": 24.5, "body_size": 10.0, "heading_size": 12.0, "name_size": 24.8, "leading": 12.0, "rule_count": 7, "rule_width": 0.4}


class SplitRightRow(Flowable):
    """A two-column row made from paragraphs and tab-like alignment, never a table."""
    def __init__(self, left: str, right: str, width: float, style: ParagraphStyle, left_ratio: float = 0.72, mode: str = "bold"):
        super().__init__()
        self.width = width
        if mode == "company":
            self.left_text = f"<i>{escape(left)}</i>"
            self.right_text = f"<i>{escape(right)}</i>"
        elif mode == "project":
            title, sep, stack = left.partition("|")
            self.left_text = f"<b>{escape(title.strip())}</b>{' | <i>' + escape(stack.strip()) + '</i>' if sep else ''}"
            self.right_text = escape(right)
        elif mode == "plain":
            self.left_text = escape(left)
            self.right_text = escape(right)
        elif mode == "skills":
            self.left_text = f"<b>{escape(left)}</b>"
            self.right_text = escape(right)
        else:
            self.left_text = f"<b>{escape(left)}</b>"
            self.right_text = escape(right)
        self.left_ratio = left_ratio
        self.mode = mode
        self.style = style

    def wrap(self, availWidth, availHeight):
        self.width = availWidth
        self.left = Paragraph(self.left_text, self.style)
        alignment = TA_LEFT if self.mode == "skills" else 2
        self.right = Paragraph(self.right_text, ParagraphStyle("ResumeRightColumn", parent=self.style, alignment=alignment))
        self.left_width = availWidth * self.left_ratio
        self.right_width = availWidth - self.left_width
        _, self.left_height = self.left.wrap(self.left_width, availHeight)
        _, self.right_height = self.right.wrap(self.right_width, availHeight)
        self.height = max(self.left_height, self.right_height)
        return availWidth, self.height

    def draw(self):
        self.left.drawOn(self.canv, 0, self.height - self.left_height)
        self.right.drawOn(self.canv, self.left_width, self.height - self.right_height)


def validate_accepted_resume(text: str, source: Dict[str, Any], profile: Dict[str, Any], confirmed_skills: List[str]) -> None:
    source_text = str(source.get("raw_text") or "")
    allowed_numbers = Counter(_NUMBER_RE.findall(source_text))
    for value in (profile.get("graduation_year"), profile.get("cgpa")):
        if value not in (None, ""):
            allowed_numbers.update(_NUMBER_RE.findall(str(value)))
    for value, count in Counter(_NUMBER_RE.findall(text)).items():
        if count > allowed_numbers[value]:
            raise ValueError("The edited resume includes a date, quantity, or metric that is not in the base resume.")
    allowed_skills = {str(x).casefold() for x in (source.get("skills") or []) + (profile.get("technical_skills") or []) + (confirmed_skills or [])}
    found = {str(x).casefold() for x in ResumeParser()._extract_skills(text)}
    unsupported = found - allowed_skills
    if unsupported:
        raise ValueError(f"The edited resume includes an unsupported skill: {sorted(unsupported)[0]}")


def _split_text(text: str):
    sections = []
    current_heading = None
    current_lines: List[str] = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            if current_lines:
                current_lines.append("")
            continue
        heading_match = re.fullmatch(
            r"(SUMMARY|SKILLS|EXPERIENCE|PROJECTS|EDUCATION|CERTIFICATIONS|ACHIEVEMENTS|ADDITIONAL INFORMATION)(?:\s*\([^\r\n]*\))?",
            line,
            re.IGNORECASE,
        )
        if heading_match:
            if current_lines or current_heading:
                sections.append((current_heading, current_lines))
            current_heading = heading_match.group(1).upper()
            current_lines = []
        else:
            current_lines.append(line)
    if current_lines or current_heading:
        sections.append((current_heading, current_lines))
    return sections


def build_docx(text: str) -> bytes:
    document = Document()
    section = document.sections[0]
    section.top_margin = Inches(0.6)
    section.bottom_margin = Inches(0.6)
    section.left_margin = Inches(0.65)
    section.right_margin = Inches(0.65)
    normal = document.styles["Normal"]
    normal.font.name = "Arial"
    normal.font.size = Pt(10)
    normal.paragraph_format.space_after = Pt(3)
    first_content = True
    for heading, lines in _split_text(text):
        if heading:
            document.add_heading(heading.title(), level=1)
        for line in lines:
            if not line:
                continue
            if first_content:
                para = document.add_paragraph()
                run = para.add_run(line)
                run.bold = True
                run.font.size = Pt(16)
                first_content = False
            elif line.startswith(("- ", "• ")):
                para = document.add_paragraph(line[2:].strip(), style="List Bullet")
                para.paragraph_format.left_indent = Inches(0.2)
            else:
                document.add_paragraph(line)
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def _pdf_template_style(template_bytes: Optional[bytes]) -> Dict[str, Any]:
    style = {
        "pagesize": A4,
        "left_margin": 0.65 * inch,
        "right_margin": 0.65 * inch,
        "top_margin": 0.6 * inch,
        "bottom_margin": 0.6 * inch,
        "body_size": 10,
        "heading_size": 12,
        "name_size": 24,
    }
    if not template_bytes:
        return style
    try:
        with pdfplumber.open(io.BytesIO(template_bytes)) as source:
            if not source.pages:
                return style
            page = source.pages[0]
            chars = [char for char in page.chars if str(char.get("text", "")).strip()]
            if not chars:
                return style
            style["pagesize"] = (float(page.width), float(page.height))
            lines: Dict[float, List[Dict[str, Any]]] = {}
            for char in chars:
                lines.setdefault(round(float(char.get("top", 0)), 1), []).append(char)
            line_starts = [min(float(char["x0"]) for char in line) for line in lines.values() if line]
            if line_starts:
                style["left_margin"] = max(24.0, statistics.median(line_starts))
            style["top_margin"] = max(18.0, min(float(char["top"]) for char in chars))
            sizes = Counter(round(float(char.get("size", 0)), 1) for char in chars)
            if sizes:
                style["body_size"] = max(8.0, min(12.0, sizes.most_common(1)[0][0]))
                style["name_size"] = max(style["body_size"] + 4, min(30.0, max(sizes)))
                larger_sizes = [size for size, count in sizes.items() if style["body_size"] < size < style["name_size"] and count >= 8]
                if larger_sizes:
                    style["heading_size"] = max(larger_sizes)
            right_edges = [max(float(char["x1"]) for char in line) for line in lines.values() if line]
            if right_edges:
                right_margin = float(page.width) - max(right_edges)
                style["right_margin"] = max(24.0, min(0.9 * inch, right_margin))
            style["bottom_margin"] = style["top_margin"]
    except Exception:
        # A malformed or scanned source still gets the ATS-friendly default layout.
        return style
    return style


def build_pdf(text: str, template_bytes: Optional[bytes] = None) -> bytes:
    buffer = io.BytesIO()
    template = _pdf_template_style(template_bytes)
    doc = SimpleDocTemplate(
        buffer, pagesize=template["pagesize"], rightMargin=template["right_margin"], leftMargin=template["left_margin"],
        topMargin=template["top_margin"], bottomMargin=template["bottom_margin"],
        title="Tailored Resume", author="RecruitOS",
    )
    styles = getSampleStyleSheet()
    name_style = ParagraphStyle("ResumeName", parent=styles["Normal"], fontName="Times-Bold", fontSize=template["name_size"], leading=template["name_size"] * 1.12, spaceAfter=5, alignment=TA_LEFT)
    heading_style = ParagraphStyle("ResumeHeading", parent=styles["Heading2"], fontName="Times-Bold", fontSize=template["heading_size"], leading=template["heading_size"] * 1.2, spaceBefore=7, spaceAfter=3, keepWithNext=True)
    body_style = ParagraphStyle("ResumeBody", parent=styles["BodyText"], fontName="Times-Roman", fontSize=template["body_size"], leading=template["body_size"] * 1.16, spaceAfter=3)
    bullet_style = ParagraphStyle("ResumeBullet", parent=body_style, leftIndent=10, firstLineIndent=-10)
    story = []
    first_content = True
    for heading, lines in _split_text(text):
        if heading:
            story.append(Paragraph(escape(heading.title()), heading_style))
        for line in lines:
            if not line:
                continue
            if first_content:
                story.append(Paragraph(escape(line), name_style))
                first_content = False
            elif line.startswith(("- ", "• ")):
                story.append(Paragraph("&#8226;&nbsp;" + escape(line[2:].strip()), bullet_style))
            else:
                story.append(Paragraph(escape(line), body_style))
    doc.build(story)
    return buffer.getvalue()


def _validated_structure(structure: Dict[str, Any]) -> Dict[str, Any]:
    value = ResumeStructure.model_validate(structure).model_dump()
    titles = [section["title"] for section in value["sections"]]
    if len(titles) != len(set(titles)) or any(title not in SECTION_ORDER for title in titles):
        raise ValueError("Resume sections must use unique supported headings.")
    return value


def build_structured_pdf(structure: Dict[str, Any], reference_bytes: Optional[bytes] = None) -> bytes:
    value = _validated_structure(structure)
    style = measure_reference_style(reference_bytes)
    style["body_size"] = max(10.0, float(style["body_size"]))
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=style["page_size"], leftMargin=style["left_margin"], rightMargin=style["right_margin"],
        topMargin=style["top_margin"], bottomMargin=style["top_margin"], title="Tailored Resume", author="RecruitOS",
    )
    base = getSampleStyleSheet()
    body = ParagraphStyle("FixedResumeBody", parent=base["BodyText"], fontName="Times-Roman", fontSize=style["body_size"], leading=style["leading"], spaceAfter=2)
    bullet = ParagraphStyle("FixedResumeBullet", parent=body, leftIndent=11, firstLineIndent=-8, spaceAfter=2)
    header_body = ParagraphStyle("FixedResumeHeader", parent=body, alignment=1, spaceAfter=0)
    name = ParagraphStyle("FixedResumeName", parent=body, fontName="Times-Bold", fontSize=style["name_size"], leading=style["name_size"] * 1.05, spaceAfter=2, alignment=1)
    section_style = ParagraphStyle("FixedResumeSection", parent=body, fontName="Times-Bold", fontSize=style["heading_size"], leading=style["leading"], spaceBefore=1, spaceAfter=0, keepWithNext=True)
    italic_style = ParagraphStyle("FixedResumeItalic", parent=body, fontName="Times-Italic")
    rule = lambda: HRFlowable(width="100%", thickness=style["rule_width"], color="#222222", spaceBefore=0, spaceAfter=2)
    story = [Paragraph(escape(value["name"]), name)]
    for detail in value["contact_details"]:
        story.append(Paragraph(escape(detail), header_body))
    header_links = [link for link in (value.get("linkedin"), value.get("github")) if link]
    if header_links:
        story.append(Paragraph(escape(" | ".join(header_links)), header_body))
    if value.get("headline"):
        story.append(Paragraph(escape(value["headline"]), header_body))
    story.append(rule())
    for section in value["sections"]:
        if not any(item.get("text", "").strip() or item.get("left", "").strip() or item.get("right", "").strip() for item in section["items"]):
            continue
        section_flow: List[Any] = [Paragraph(escape(section["title"]), section_style), rule()]
        row_index = 0
        for item in section["items"]:
            if not any(item.get(key, "").strip() for key in ("text", "left", "right")):
                continue
            if item["kind"] == "bullet":
                section_flow.append(Paragraph("- " + escape(item["text"]), bullet))
            elif item["kind"] == "row" and item.get("right"):
                if section["title"] == "TECHNICAL SKILLS":
                    ratio, mode = 0.27, "skills"
                elif section["title"] == "PROJECTS":
                    ratio, mode = 0.72, "project"
                elif section["title"] in {"EXPERIENCE", "LEADERSHIP"}:
                    ratio, mode = 0.72, "bold" if row_index == 0 else "company"
                elif section["title"] == "EDUCATION":
                    ratio, mode = 0.72, "bold" if row_index == 0 else "company"
                else:
                    ratio, mode = 0.72, "bold"
                section_flow.append(SplitRightRow(item.get("left", ""), item["right"], doc.width, body, left_ratio=ratio, mode=mode))
                row_index += 1
            else:
                item_style = italic_style if section["title"] in {"PROJECTS", "EDUCATION"} else body
                section_flow.append(Paragraph(escape(item.get("text", "")), item_style))
        if section["title"] == "EDUCATION":
            story.append(KeepTogether(section_flow))
        else:
            story.extend(section_flow)
    doc.build(story)
    return buffer.getvalue()


def build_structured_docx(structure: Dict[str, Any], reference_bytes: Optional[bytes] = None) -> bytes:
    value = _validated_structure(structure)
    style = measure_reference_style(reference_bytes)
    style["body_size"] = max(10.0, float(style["body_size"]))
    document = Document()
    page = document.sections[0]
    page.page_width = Inches(style["page_size"][0] / 72)
    page.page_height = Inches(style["page_size"][1] / 72)
    page.left_margin = Inches(style["left_margin"] / 72)
    page.right_margin = Inches(style["right_margin"] / 72)
    page.top_margin = Inches(style["top_margin"] / 72)
    page.bottom_margin = Inches(style["top_margin"] / 72)
    normal = document.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(style["body_size"])
    normal.paragraph_format.space_after = Pt(2)
    normal.paragraph_format.line_spacing = Pt(style["leading"])

    para = document.add_paragraph()
    run = para.add_run(value["name"])
    run.bold = True
    run.font.name = "Times New Roman"
    run.font.size = Pt(style["name_size"])
    header_links = [link for link in (value.get("linkedin"), value.get("github")) if link]
    for detail in [*value["contact_details"], *([" | ".join(header_links)] if header_links else []), *([value["headline"]] if value.get("headline") else [])]:
        document.add_paragraph(detail)

    def add_rule(paragraph):
        p_pr = paragraph._p.get_or_add_pPr()
        borders = p_pr.find("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}pBdr")
        if borders is None:
            from docx.oxml import OxmlElement
            borders = OxmlElement("w:pBdr")
            p_pr.append(borders)
        from docx.oxml import OxmlElement
        bottom = OxmlElement("w:bottom")
        bottom.set("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val", "single")
        bottom.set("{http://schemas.openxmlformats.org/wordprocessingml/2006/main}sz", "4")
        borders.append(bottom)

    rule_para = document.add_paragraph()
    add_rule(rule_para)
    for section in value["sections"]:
        if not any(item.get("text", "").strip() or item.get("left", "").strip() or item.get("right", "").strip() for item in section["items"]):
            continue
        heading = document.add_paragraph()
        heading.paragraph_format.space_before = Pt(2)
        run = heading.add_run(section["title"])
        run.bold = True
        run.font.size = Pt(style["heading_size"])
        add_rule(heading)
        row_index = 0
        for item in section["items"]:
            if not any(item.get(key, "").strip() for key in ("text", "left", "right")):
                continue
            if item["kind"] == "bullet":
                paragraph = document.add_paragraph(style="List Bullet")
                paragraph.paragraph_format.left_indent = Inches(11 / 72)
                paragraph.paragraph_format.first_line_indent = Inches(-8 / 72)
                paragraph.add_run(item["text"])
            elif item["kind"] == "row" and item.get("right"):
                paragraph = document.add_paragraph()
                left = item.get("left", "")
                if section["title"] == "TECHNICAL SKILLS":
                    skill_tab = (page.page_width.inches - page.left_margin.inches - page.right_margin.inches) * 0.27
                    paragraph.paragraph_format.tab_stops.add_tab_stop(Inches(skill_tab), WD_TAB_ALIGNMENT.LEFT)
                else:
                    paragraph.paragraph_format.tab_stops.add_tab_stop(Inches(page.page_width.inches - page.left_margin.inches - page.right_margin.inches), WD_TAB_ALIGNMENT.RIGHT)
                if section["title"] == "PROJECTS" and "|" in left:
                    project_title, _, tech_stack = left.partition("|")
                    run = paragraph.add_run(project_title.strip())
                    run.bold = True
                    tech_run = paragraph.add_run(" | " + tech_stack.strip())
                    tech_run.italic = True
                else:
                    run = paragraph.add_run(left)
                    run.bold = row_index == 0 or section["title"] == "TECHNICAL SKILLS"
                    run.italic = section["title"] in {"EXPERIENCE", "LEADERSHIP", "EDUCATION"} and row_index > 0
                right_run = paragraph.add_run("\t" + item["right"])
                right_run.italic = section["title"] in {"EXPERIENCE", "LEADERSHIP", "EDUCATION"} and row_index > 0
                row_index += 1
            else:
                paragraph = document.add_paragraph(item.get("text", ""))
                if section["title"] in {"PROJECTS", "EDUCATION"}:
                    for run in paragraph.runs:
                        run.italic = True
    output = io.BytesIO()
    document.save(output)
    return output.getvalue()
