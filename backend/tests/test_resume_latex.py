from pathlib import Path
from collections import Counter
import os
import re
import shutil

import fitz
import pytest

from app.services.resume_latex import compile_resume_pdf, render_resume_tex
from app.services.resume_structure import SECTION_ORDER, extract_resume_text, parse_resume_structure

_LOCAL_TECTONIC = Path(__file__).resolve().parents[1] / "data" / "tools" / ("tectonic.exe" if os.name == "nt" else "tectonic")
_HAS_LATEX_ENGINE = bool(shutil.which("tectonic") or shutil.which("pdflatex") or _LOCAL_TECTONIC.is_file())


def _resume(name: str, project: str, summary: str = "Summary text"):
    return {
        "name": name,
        "contact_details": ["candidate@example.test | +91 1234567890"],
        "linkedin": "https://www.linkedin.com/in/candidate",
        "github": "javascript:alert(1)",
        "sections": [
            {"title": "SUMMARY", "items": [{"kind": "text", "text": summary}]},
            {"title": "TECHNICAL SKILLS", "items": [{"kind": "row", "left": "Languages", "right": "Python, C++ & SQL", "text": "Languages: Python, C++ & SQL"}]},
            {"title": "EXPERIENCE", "items": [
                {"kind": "row", "left": "Software Engineer with a deliberately long title that must wrap cleanly", "right": "May 2025 - Present", "text": "Software Engineer | May 2025 - Present"},
                {"kind": "row", "left": "Example Company", "right": "Pune, India", "text": "Example Company | Pune, India"},
                {"kind": "bullet", "text": "Built a safe API with 2 services & 30 users."},
            ]},
            {"title": "PROJECTS", "items": [
                {"kind": "row", "left": project, "right": "Jan 2026 - Present", "text": f"{project} | Jan 2026 - Present"},
                {"kind": "text", "text": "Tools: Python, FastAPI"},
                {"kind": "bullet", "text": "Created one project in 2026."},
            ]},
            {"title": "EDUCATION", "items": [
                {"kind": "row", "left": "Example College", "right": "Mumbai", "text": "Example College | Mumbai"},
                {"kind": "row", "left": "B.E. Electrical Engineering", "right": "2022 - 2026", "text": "B.E. Electrical Engineering | 2022 - 2026"},
            ]},
            {"title": "LEADERSHIP", "items": [
                {"kind": "row", "left": "Club Lead", "right": "Aug 2024 - Present", "text": "Club Lead | Aug 2024 - Present"},
                {"kind": "row", "left": "Student Club", "right": "Mumbai", "text": "Student Club | Mumbai"},
                {"kind": "bullet", "text": "Led 4 volunteers."},
            ]},
        ],
    }


def test_generic_template_has_no_private_source_content_and_uses_guarded_engine_lines():
    template_path = Path(__file__).resolve().parents[1] / "app" / "templates" / "resume.tex.j2"
    template = template_path.read_text(encoding="utf-8")
    assert "Dwarkesh" not in template
    assert "Jhpiego" not in template
    assert "PrepBuddy" not in template
    assert "\\ifdefined\\pdfgentounicode" in template
    assert "\\newcommand{\\head}" in template
    assert "\\newcommand{\\proj}" in template


def test_jinja_render_uses_only_verified_fields_escapes_text_and_skips_empty_sections():
    first = _resume("Candidate One", "Project One")
    second = _resume("Candidate Two & Co_%", "Project Two")
    second["sections"][0]["items"] = []
    second["sections"][2]["items"] = []
    second["sections"][3]["items"] = []
    second["sections"][5]["items"] = []

    rendered_first = render_resume_tex(first)
    rendered_second = render_resume_tex(second)

    assert "Candidate One" in rendered_first and "Project One" in rendered_first
    assert "Candidate Two \\& Co\\_\\%" in rendered_second
    assert "Project Two" not in rendered_first
    assert "Candidate One" not in rendered_second
    assert "javascript:" not in rendered_second
    assert "B.E. Electrical Engineering" in rendered_second
    assert "\\begin{itemize}" not in rendered_second
    assert "\\section{Summary}" not in rendered_second
    assert "\\section{Experience}" not in rendered_second
    assert "\\begin{minipage}[t]{0.69\\linewidth}" in rendered_first


def test_multiple_company_entries_keep_each_title_and_date_grouped():
    structure = _resume("Candidate", "Project")
    experience = structure["sections"][2]["items"]
    experience.extend([
        {"kind": "row", "left": "Second Company", "right": "Delhi", "text": "Second Company | Delhi"},
        {"kind": "row", "left": "Senior Engineer", "right": "Jan 2023 - Apr 2024", "text": "Senior Engineer | Jan 2023 - Apr 2024"},
        {"kind": "bullet", "text": "Led a second team."},
    ])
    rendered = render_resume_tex(structure)
    assert r"\head{Software Engineer with a deliberately long title that must wrap cleanly}{May 2025 -- Present}{Example Company}{Pune, India}" in rendered
    assert r"\head{Senior Engineer}{Jan 2023 -- Apr 2024}{Second Company}{Delhi}" in rendered


def test_original_section_order_headline_unicode_and_bold_spans():
    structure = _resume("Candidate Name", "Example Project")
    structure["headline"] = "Electrical & Computer Engineering"
    curly_apostrophe, en_dash = chr(0x2019), chr(0x2013)
    summary = structure["sections"][0]["items"][0]
    summary["text"] = f"Founder{curly_apostrophe}s role {en_dash} 2026"
    summary["spans"] = [
        {"text": f"Founder{curly_apostrophe}s", "bold": True},
        {"text": f" role {en_dash} 2026", "bold": False},
    ]
    structure["sections"] = [structure["sections"][3], *structure["sections"][:3], *structure["sections"][4:]]
    rendered = render_resume_tex(structure)
    assert rendered.index(r"\section{Projects}") < rendered.index(r"\section{Summary}")
    assert r"\textbf{Founder's} role -- 2026" in rendered
    assert "Electrical \\& Computer Engineering" in rendered
    assert r"\mbox{Candidate Name}" in rendered

    if _HAS_LATEX_ENGINE:
        with fitz.open(stream=compile_resume_pdf(structure), filetype="pdf") as document:
            assert len(document) == 1
            lines = document[0].get_text().splitlines()
            text = " ".join(lines)
            assert "Candidate Name" in text
            assert lines[0] == "Candidate Name"
            assert "Founder" in text and "2026" in text
            headline_index = lines.index("Electrical & Computer Engineering")
            assert "linkedin.com/in/candidate" in lines[headline_index - 1]
            assert lines.index("Electrical & Computer Engineering") < lines.index("SUMMARY")
            plain_text = re.sub(r"\s+", " ", text).casefold().replace(chr(0x2013), "-").replace(chr(0x2019), "'")
            source_phrase = f"founder{chr(0x2019)}s role {chr(0x2013)} 2026"
            source_normalized = source_phrase.casefold().replace(chr(0x2013), "-").replace(chr(0x2019), "'")
            assert source_normalized in plain_text


@pytest.mark.skipif(not _HAS_LATEX_ENGINE, reason="Tectonic/pdfLaTeX is not installed")
def test_header_without_contacts_or_links_compiles():
    structure = _resume("Candidate Name", "Example Project")
    structure["contact_details"] = []
    structure["linkedin"] = None
    structure["github"] = None
    structure["headline"] = "Electrical Engineering Student"
    with fitz.open(stream=compile_resume_pdf(structure), filetype="pdf") as document:
        lines = document[0].get_text().splitlines()
        assert lines[0] == "Candidate Name"
        assert lines[1] == "Electrical Engineering Student"

def test_source_text_fidelity_and_one_page_reference_render():
    reference = Path(__file__).resolve().parents[2] / "refrence resume.pdf"
    if not reference.exists():
        pytest.skip("the local reference resume is not present")
    source_bytes = reference.read_bytes()
    source_text = extract_resume_text(source_bytes, "pdf")
    structure = parse_resume_structure(source_bytes, "pdf")
    project_items = next(section["items"] for section in structure["sections"] if section["title"] == "PROJECTS")
    assert any(item["kind"] == "row" and "Recruit Automated" in item["left"] and item["right"] == "In Progress" for item in project_items)
    output_bytes = compile_resume_pdf(structure)
    with fitz.open(stream=output_bytes, filetype="pdf") as document:
        assert len(document) == 1
        output_text = "\n".join(page.get_text() for page in document)
        output_spans = [span for block in document[0].get_text("dict")["blocks"] for line in block.get("lines", []) for span in line["spans"]]
        bold_text = " ".join(span["text"] for span in output_spans if span["flags"] & 16)

    normalize = lambda value: re.sub(r"\s+", " ", value).casefold().replace(chr(0x2013), "-").replace(chr(0x2014), "-").replace(chr(0x2019), "'").replace(chr(0x2018), "'")
    source_normalized, output_normalized = normalize(source_text), normalize(output_text)
    assert normalize(structure["name"]) in output_normalized
    assert output_text.splitlines()[0].strip() == structure["name"]
    assert "affiliate" in output_normalized
    assert "coursework:" in output_normalized
    assert "deep learning" in output_normalized
    assert "recruit automated: job application agent" in output_normalized
    assert "coursework:" in normalize(source_text)
    assert "coursework:" in normalize(bold_text)
    number_pattern = re.compile(r"\d[\d,]*(?:\.\d+)?%?")
    assert Counter(number_pattern.findall(source_normalized)) == Counter(number_pattern.findall(output_normalized))
    dash_count = lambda value: len(re.findall(r"--|(?<!-)-(?!-)|" + chr(0x2013) + "|" + chr(0x2014), value))
    assert dash_count(source_text) == dash_count(output_text)
    apostrophe_count = lambda value: sum(value.count(char) for char in ("'", chr(0x2019), chr(0x2018)))
    assert apostrophe_count(source_text) == apostrophe_count(output_text)


@pytest.mark.skipif(not _HAS_LATEX_ENGINE, reason="Tectonic/pdfLaTeX is not installed")
@pytest.mark.parametrize("structure", [_resume("Current Resume User", "Example Project"), _resume("Sample User", "Sample Project")])
def test_compile_current_and_different_sample_to_a4_one_or_two_pages(structure):
    pdf_bytes = compile_resume_pdf(structure)
    with fitz.open(stream=pdf_bytes, filetype="pdf") as document:
        assert len(document) in (1, 2)
        assert all(abs(page.rect.width - 595.276) < 2 and abs(page.rect.height - 841.89) < 2 for page in document)
        full_text = "\n".join(page.get_text() for page in document)
        assert structure["name"] in full_text
        assert "LEADERSHIP" in full_text
