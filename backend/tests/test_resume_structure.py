from collections import Counter
import json
from pathlib import Path
import re
import io

import pdfplumber
import pymupdf
import pytest
from reportlab.pdfgen import canvas

from app.services.resume_export import build_structured_docx, build_structured_pdf, measure_reference_style
from app.services.resume_structure import (
    GeminiResumeExtraction,
    SECTION_ORDER,
    TailoringEdits,
    apply_tailoring_edits,
    extract_resume_structure_with_gemini,
    parse_resume_structure,
    resume_structure_text,
    _split_dates,
    tailor_verified_structure,
    validate_resume_extraction,
    validate_structure_preservation,
)


def _sample_structure():
    return {
        "name": "Candidate Name",
        "contact_details": ["name@example.test | +91 1234567890"],
        "linkedin": "https://linkedin.com/in/candidate",
        "github": "https://github.com/candidate",
        "sections": [
            {"title": "SUMMARY", "items": [{"kind": "text", "text": "Electrical engineering student with 2026 internship experience."}]},
            {"title": "TECHNICAL SKILLS", "items": [{"kind": "row", "text": "Languages: Python, SQL", "left": "Languages", "right": "Python, SQL"}]},
            {"title": "EXPERIENCE", "items": [
                {"kind": "row", "text": "Engineer | Jan 2025 - Feb 2026", "left": "Engineer", "right": "Jan 2025 - Feb 2026"},
                {"kind": "row", "text": "Example Co | Pune", "left": "Example Co", "right": "Pune"},
                {"kind": "bullet", "text": "Built 2 APIs for 30 users."},
            ]},
            {"title": "PROJECTS", "items": [{"kind": "bullet", "text": "Created a project in 2025."}]},
            {"title": "EDUCATION", "items": [{"kind": "text", "text": "Example College | 2022 - 2026 | B.E. Electrical Engineering | Pune"}]},
            {"title": "LEADERSHIP", "items": [{"kind": "bullet", "text": "Led 4 volunteers in 2025."}]},
        ],
    }


def test_wrapped_pdf_lines_join_into_one_bullet():
    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=(595.3, 841.9))
    pdf.setFont("Times-Roman", 10)
    pdf.drawString(32, 800, "Candidate Name")
    pdf.drawString(32, 770, "EXPERIENCE")
    pdf.drawString(32, 750, "- Built a reliable system across")
    pdf.drawString(44, 738, "multiple teams and services.")
    pdf.save()
    structure = parse_resume_structure(buffer.getvalue(), "pdf")
    experience = next(section for section in structure["sections"] if section["title"] == "EXPERIENCE")
    bullets = [item["text"] for item in experience["items"] if item["kind"] == "bullet"]
    assert bullets == ["Built a reliable system across multiple teams and services."]


def test_tailoring_cannot_drop_sections_or_change_degree_dates_numbers():
    source = _sample_structure()
    edits = {
        "summary": ["Electrical engineering student with 2026 internship experience."],
        "skills": [{"category": "Languages", "skills": "SQL, Python"}],
        "experience_bullets": ["Built 2 reliable APIs for 30 users."],
        "project_bullets": ["Created a project in 2025."],
        "leadership_bullets": ["Led 4 volunteers in 2025."],
    }
    final = apply_tailoring_edits(source, edits)
    validate_structure_preservation(source, final)
    assert [section["title"] for section in final["sections"]] == SECTION_ORDER
    bad = {**final, "sections": [section for section in final["sections"] if section["title"] != "EDUCATION"]}
    with pytest.raises(ValueError):
        validate_structure_preservation(source, bad)
    bad_degree = {**final, "sections": [dict(section) for section in final["sections"]]}
    bad_degree["sections"][4] = {"title": "EDUCATION", "items": [{"kind": "text", "text": "B.Tech Electrical Engineering"}]}
    with pytest.raises(ValueError, match="fixed content"):
        validate_structure_preservation(source, bad_degree)
    with pytest.raises(ValueError, match="number, or metric"):
        apply_tailoring_edits(source, {**edits, "experience_bullets": ["Built 3 reliable APIs for 30 users."]})


def test_reordered_skills_keep_bold_spans_aligned_with_their_text():
    source = _sample_structure()
    skill_row = source["sections"][1]["items"][0]
    skill_row["spans"] = [
        {"text": "Languages", "bold": True},
        {"text": ": ", "bold": False},
        {"text": "Python", "bold": True},
        {"text": ", ", "bold": False},
        {"text": "SQL", "bold": False},
    ]
    edits = {
        "summary": ["Electrical engineering student with 2026 internship experience."],
        "skills": [{"category": "Languages", "skills": "SQL, Python"}],
        "experience_bullets": ["Built 2 APIs for 30 users."],
        "project_bullets": ["Created a project in 2025."],
        "leadership_bullets": ["Led 4 volunteers in 2025."],
    }

    tailored = apply_tailoring_edits(source, edits)
    row = tailored["sections"][1]["items"][0]

    assert row["text"] == "Languages: SQL, Python"
    assert "".join(span["text"] for span in row["spans"]) == row["text"]
    bold_text = "".join(span["text"] for span in row["spans"] if span["bold"])
    assert "Languages" in bold_text
    assert "Python" in bold_text
    assert "SQL" not in bold_text


def test_resume_extraction_requires_all_sections_and_preserves_dates_and_numbers():
    source = _sample_structure()
    raw_text = resume_structure_text(source)
    assert validate_resume_extraction(source, raw_text) == []

    broken = {**source, "sections": [dict(section) for section in source["sections"]]}
    broken["sections"][3] = {"title": "PROJECTS", "items": []}
    errors = validate_resume_extraction(broken, raw_text)
    assert any("source contains a PROJECTS heading" in error for error in errors)

    broken = {**source, "sections": [dict(section) for section in source["sections"]]}
    broken["sections"][2] = {
        "title": "EXPERIENCE",
        "items": [item for item in source["sections"][2]["items"] if "2 APIs" not in item.get("text", "")],
    }
    assert any("Dates or numbers are missing or changed" in error for error in validate_resume_extraction(broken, raw_text))


def test_extraction_validation_accepts_en_dash_converted_to_hyphen_but_detects_a_dropped_dash():
    source = _sample_structure()
    text = resume_structure_text(source)
    source_dash_text = text.replace("Jan 2025 - Feb 2026", f"Jan 2025 {chr(0x2013)} Feb 2026")
    assert validate_resume_extraction(source, source_dash_text) == []
    missing_dash_text = text.replace("Jan 2025 - Feb 2026", "Jan 2025 Feb 2026")
    assert any("dash punctuation" in error for error in validate_resume_extraction(source, missing_dash_text))


def test_split_dates_keeps_month_with_year():
    assert _split_dates("PrepBuddy AI May 2026 - Present") == ("PrepBuddy AI", "May 2026 - Present")
    assert _split_dates("Recruit Automated: Job Application Agent | FastAPI, React In Progress") == (
        "Recruit Automated: Job Application Agent | FastAPI, React", "In Progress"
    )
    assert _split_dates("Executive Committee Member Aug 2025 – Present") == ("Executive Committee Member", "Aug 2025 – Present")


def test_gemini_resume_extractor_sends_pdf_and_uses_fixed_schema(monkeypatch):
    from google import genai
    from app.services import resume_structure
    from app.api.resumes import _gemini_extraction_failure_message

    extraction = GeminiResumeExtraction(
        name="Candidate Name",
        contact_details=["name@example.test"],
        headline="Engineering student",
        section_order=["EDUCATION", "SUMMARY", "PROJECTS", "TECHNICAL SKILLS", "EXPERIENCE", "LEADERSHIP"],
        summary=[{"kind": "text", "text": "Student with 2026 experience."}],
        skills=[{"category": "Languages", "skills": "Python, SQL"}],
        experience=[{"kind": "bullet", "text": "Built 2 APIs for 30 users."}],
        projects=[{"kind": "text", "text": "Project 2025"}],
        education=[{"kind": "text", "text": "B.E. 2022 - 2026"}],
        leadership=[{"kind": "bullet", "text": "Led 4 volunteers."}],
    )
    captured = {}

    class FakeModels:
        def generate_content(self, **kwargs):
            captured.update(kwargs)
            return type("Response", (), {"parsed": extraction, "text": extraction.model_dump_json()})()

    class FakeClient:
        def __init__(self, **_kwargs):
            self.models = FakeModels()

    monkeypatch.setenv("GEMINI_API_KEY", "mock-key")
    monkeypatch.setattr(genai, "Client", FakeClient)
    result = extract_resume_structure_with_gemini(b"%PDF-mock", "gemini-test-flash")
    assert result["name"] == "Candidate Name"
    assert result["headline"] == "Engineering student"
    assert [section["title"] for section in result["sections"]] == extraction.section_order
    skills = next(section for section in result["sections"] if section["title"] == "TECHNICAL SKILLS")
    assert skills["items"][0]["right"] == "Python, SQL"
    assert captured["contents"][1].inline_data.mime_type == "application/pdf"
    assert captured["contents"][1].inline_data.data == b"%PDF-mock"
    assert captured["config"].response_mime_type == "application/json"
    assert captured["config"].response_schema is None
    assert captured["config"].response_json_schema["type"] == "object"
    assert "additionalProperties" in captured["config"].response_json_schema

    class RateLimited:
        code = 429

    class Overloaded:
        code = 503

    class GatewayTimeout:
        code = 504

    assert "rate limited" in _gemini_extraction_failure_message(RateLimited())
    assert "temporarily overloaded" in _gemini_extraction_failure_message(Overloaded())
    assert "timed out" in _gemini_extraction_failure_message(GatewayTimeout())


def test_small_caps_name_ligature_and_bold_span_normalization():
    from app.services.resume_structure import _extraction_to_structure, _normalize_name_and_contacts

    extraction = GeminiResumeExtraction(
        name="D R",
        contact_details=["WARKESH ATHORE", "dwarkesh@example.test"],
        summary=[{"kind": "text", "text": "Jhpiego is a Johns Hopkins University Affifiliate.", "spans": [
            {"text": "Jhpiego", "bold": True}, {"text": " is a Johns Hopkins University Affifiliate.", "bold": False}
        ]}],
        skills=[], experience=[], projects=[], education=[], leadership=[],
    )
    result = _extraction_to_structure(extraction)
    assert result["name"] == "DWARKESH RATHORE"
    assert result["contact_details"] == ["dwarkesh@example.test"]
    assert _normalize_name_and_contacts("D R / WARKESH ATHORE", ["dwarkesh@example.test"])[0] == "DWARKESH RATHORE"
    summary = next(section for section in result["sections"] if section["title"] == "SUMMARY")["items"][0]
    assert summary["text"].endswith("Affiliate.")
    assert summary["spans"][0] == {"text": "Jhpiego", "bold": True}


def test_accept_unchanged_verified_structure_saves_json_skill_rows(monkeypatch):
    from app.api import resumes

    source = _sample_structure()
    created = {}

    class FakeRepository:
        def create_resume(self, **kwargs):
            created.update(kwargs)
            return {"id": 123, "file_name": kwargs["file_name"], "file_type": kwargs["file_type"]}

    repository = FakeRepository()
    monkeypatch.setattr(resumes, "_base_context", lambda _user_id: (repository, {"id": 10}, {"full_name": "Candidate"}, {}))
    monkeypatch.setattr(resumes, "get_repository", lambda: repository)
    monkeypatch.setattr(resumes, "save_encrypted_resume", lambda *_args: "mock/resume.pdf.enc")
    monkeypatch.setattr(resumes, "compile_resume_pdf", lambda _structure: b"verified-latex-pdf")

    result = resumes.accept_tailored_resume(
        resumes.AcceptedResumeRequest(structure=source, source_structure=source),
        {"id": 7},
    )

    assert result["accepted"] is True
    assert created["parsed_data"]["skills"] == ["Python, SQL"]
    assert created["make_active"] is False


@pytest.mark.asyncio
async def test_gemini_edits_are_mocked_and_unsupported_numbers_fall_back(monkeypatch):
    from app.services import resume_structure

    source = _sample_structure()
    captured = {}

    def mock_model(_key, _model, prompt):
        captured["prompt"] = prompt
        return TailoringEdits(
            summary=["Electrical engineering student with 2026 internship experience."],
            skills=[{"category": "Languages", "skills": "SQL, Python"}],
            experience_bullets=["Built 3 reliable APIs for 30 users."],
            project_bullets=["Created a project in 2025."],
            leadership_bullets=["Led 4 volunteers in 2025."],
        )

    monkeypatch.setenv("GEMINI_API_KEY", "mock-only")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-test-flash")
    monkeypatch.setattr(resume_structure, "_call_gemini", mock_model)
    resume_structure._CACHE.clear()
    result = await tailor_verified_structure(
        987654, source, {"title": "Engineer", "description": "Python"},
        {"full_name": "Candidate Name", "email": "name@example.test", "phone": "+911234567890"}, True,
    )
    assert "Candidate Name" not in captured["prompt"]
    assert "name@example.test" not in captured["prompt"]
    assert result["tailored_structure"] == result["original_structure"]
    assert "unsupported edit" in result["notice"]


def test_reference_template_exports_preserve_content_and_measure_style():
    reference = Path(__file__).resolve().parents[2] / "refrence resume.pdf"
    if not reference.exists():
        pytest.skip("reference_resume.pdf is not present")
    source_bytes = reference.read_bytes()
    structure = parse_resume_structure(source_bytes, "pdf")
    style = measure_reference_style(source_bytes)
    assert style["page_size"] == pytest.approx((595.3, 841.9), abs=1)
    assert style["body_size"] == pytest.approx(10, abs=0.2)
    assert style["heading_size"] == pytest.approx(12, abs=0.2)
    assert style["rule_count"] == 7

    output = build_structured_pdf(structure, reference_bytes=source_bytes)
    with pdfplumber.open(io.BytesIO(source_bytes)) as original, pdfplumber.open(io.BytesIO(output)) as generated:
        source_text = "\n".join(page.extract_text(x_tolerance=1.5) or "" for page in original.pages)
        output_text = "\n".join(page.extract_text(x_tolerance=1.5) or "" for page in generated.pages)
        assert len(generated.pages) in (1, 2)
        for heading in SECTION_ORDER:
            assert heading in output_text
        assert Counter(re.findall(r"\d+(?:[.,]\d+)*%?", source_text)) == Counter(re.findall(r"\d+(?:[.,]\d+)*%?", output_text))
        assert sum(item["kind"] == "bullet" for section in structure["sections"] for item in section["items"]) == len(re.findall(r"(?m)^\s*-\s", output_text))

    empty_section_structure = json.loads(json.dumps(structure))
    empty_section_structure["sections"][-1]["items"] = []
    empty_section_pdf = build_structured_pdf(empty_section_structure, reference_bytes=source_bytes)
    with pdfplumber.open(io.BytesIO(empty_section_pdf)) as generated:
        output_text = "\n".join(page.extract_text(x_tolerance=1.5) or "" for page in generated.pages)
        assert "LEADERSHIP" not in output_text

    docx_bytes = build_structured_docx(structure, reference_bytes=source_bytes)
    assert docx_bytes.startswith(b"PK")

    source_render = pymupdf.open(stream=source_bytes, filetype="pdf")[0].get_pixmap(alpha=False)
    output_doc = pymupdf.open(stream=output, filetype="pdf")
    output_render = output_doc[0].get_pixmap(alpha=False)
    assert (output_render.width, output_render.height) == (source_render.width, source_render.height)
    assert len(output_doc) <= 2
