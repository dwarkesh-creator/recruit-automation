"""Render a verified resume structure with the private-content-free LaTeX template."""

from __future__ import annotations

from pathlib import Path
import os
import re
import shutil
import subprocess
import tempfile
from typing import Any, Dict, List
from urllib.parse import quote, urlsplit, urlunsplit

import pymupdf
from jinja2 import Environment, FileSystemLoader, StrictUndefined

from app.services.resume_structure import ResumeStructure


TEMPLATE_PATH = Path(__file__).resolve().parents[1] / "templates" / "resume.tex.j2"
_DATE_HINT = re.compile(r"\b(?:19|20)\d{2}\b|\b(?:present|current|in progress)\b", re.I)


class ResumeLatexError(RuntimeError):
    pass


def latex_escape(value: Any) -> str:
    """Escape user text for LaTeX's normal text mode."""
    ligatures = str.maketrans({"\ufb00": "ff", "\ufb01": "fi", "\ufb02": "fl", "\ufb03": "ffi", "\ufb04": "ffl", "\ufb05": "st", "\ufb06": "st"})
    text = " ".join(str(value or "").translate(ligatures).split())
    substitutions = {
        "\\": r"\textbackslash{}",
        "&": r"\&",
        "%": r"\%",
        "$": r"\$",
        "#": r"\#",
        "_": r"\_",
        "{": r"\{",
        "}": r"\}",
        "~": r"\textasciitilde{}",
        "^": r"\textasciicircum{}",
        "\u2013": "--",
        "\u2014": "---",
        "\u2018": "`",
        "\u2019": "'",
        "\u201c": "``",
        "\u201d": "''",
    }
    escaped = "".join(substitutions.get(char, char) for char in text)
    months = r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
    escaped = re.sub(rf"(?<=\d)\s*-\s*(?=\d|{months}\s+\d{{4}}\b|Present\b|Current\b|In\s+Progress\b)", " -- ", escaped, flags=re.I)
    # Tectonic's XeTeX backend maps Charter ligature glyphs incorrectly in
    # extracted text. Emit the T1 glyph codes directly to keep the visible
    # word and the PDF text layer faithful without changing the font.
    codes = {"ffi": (102, 102, 105), "ffl": (102, 102, 108), "fi": (102, 105), "fl": (102, 108)}
    return re.sub(r"ffi|ffl|fi|fl", lambda match: "".join(f"\\char{code}{{}}" for code in codes[match.group(0)]), escaped)


def _render_spans(text: str, spans: List[Dict[str, Any]]) -> str:
    if not spans or "".join(str(span.get("text", "")) for span in spans) != text:
        return latex_escape(text)
    def escape_span(value: str) -> str:
        leading = " " if value[:1].isspace() else ""
        trailing = " " if value[-1:].isspace() else ""
        return leading + latex_escape(value) + trailing
    return "".join(
        (r"\textbf{" + escape_span(span["text"]) + "}") if span.get("bold") else escape_span(span["text"])
        for span in spans
    )


def _component_spans(item: Dict[str, Any], value: str) -> List[Dict[str, Any]]:
    full_text = str(item.get("text", ""))
    start = full_text.find(value)
    spans = item.get("spans") or []
    if start < 0 or not spans or "".join(str(span.get("text", "")) for span in spans) != full_text:
        return []
    stop = start + len(value)
    cursor = 0
    result = []
    for span in spans:
        span_text = str(span.get("text", ""))
        left, right = max(start, cursor), min(stop, cursor + len(span_text))
        if left < right:
            result.append({"text": span_text[left - cursor:right - cursor], "bold": bool(span.get("bold"))})
        cursor += len(span_text)
    return result


def validated_http_url(value: Any) -> str:
    """Return a TeX-safe canonical HTTP(S) URL, or an empty string."""
    raw = str(value or "").strip()
    if not raw or any(ord(char) < 32 or char in "{}\\" for char in raw):
        return ""
    try:
        parsed = urlsplit(raw)
        if parsed.scheme.casefold() not in {"http", "https"} or not parsed.hostname:
            return ""
        if parsed.username or parsed.password or parsed.port:
            return ""
        host = parsed.hostname.encode("idna").decode("ascii").casefold()
        if not re.fullmatch(r"[a-z0-9.-]+", host) or "." not in host:
            return ""
        path = quote(parsed.path, safe="/-._~")
        # Query and fragment characters are omitted so user input cannot escape \href's argument.
        return urlunsplit((parsed.scheme.casefold(), host, path, "", ""))
    except (UnicodeError, ValueError):
        return ""


def _section_items(structure: Dict[str, Any], title: str) -> List[Dict[str, str]]:
    section = next((item for item in structure["sections"] if item["title"] == title), None)
    return [item for item in (section or {}).get("items", []) if any(str(item.get(key, "")).strip() for key in ("text", "left", "right"))]


def _has_date(item: Dict[str, Any]) -> bool:
    return bool(_DATE_HINT.search(str(item.get("right") or item.get("text") or "")))


def _split_entries(items: List[Dict[str, str]], mode: str) -> List[Dict[str, Any]]:
    entries: List[Dict[str, Any]] = []
    current: Dict[str, Any] = {"role": "", "dates": "", "company": "", "location": "", "title": "", "stack": "", "college": "", "degree": "", "years": "", "coursework_lines": [], "bullets": []}

    def flush() -> None:
        if any(current.get(key) for key in ("role", "company", "title", "college", "degree", "coursework_lines", "bullets")):
            entries.append(dict(current, bullets=list(current["bullets"]), coursework_lines=list(current["coursework_lines"])))
        current.update(role="", dates="", company="", location="", title="", stack="", bullets=[], college="", degree="", years="", coursework="", coursework_lines=[])

    for item in items:
        kind = item.get("kind")
        if kind == "row":
            left, right = str(item.get("left", "")).strip(), str(item.get("right", "")).strip()
            if right and _has_date(item):
                if mode == "education":
                    if current.get("college") and current.get("degree"):
                        flush()
                    if current.get("college"):
                        current["degree"], current["years"] = left, right
                    else:
                        current["college"], current["years"] = left, right
                else:
                    if current["dates"]:
                        flush()
                if mode == "project":
                    title, separator, stack = left.partition("|")
                    current["title"], current["dates"] = title.strip(), right
                    current["stack"] = stack.strip() if separator else ""
                elif mode != "education":
                    current["role"], current["dates"] = left, right
            elif mode == "project":
                if not current["title"]:
                    current["title"] = left
                if not current["stack"]:
                    current["stack"] = left if not right else f"{left} | {right}"
                elif left or right:
                    current["stack"] += f" | {left} {right}".strip()
            elif mode == "education":
                if not current.get("college"):
                    current["college"], current["location"] = left, right
                elif not current.get("degree"):
                    current["degree"] = left
                    current["location"] = right or current.get("location", "")
                elif left or right:
                    current["coursework_lines"].append({"text": " ".join(value for value in (left, right) if value), "spans": []})
            else:
                if current["dates"] and current["company"] and current["role"] and left:
                    flush()
                if not current["company"]:
                    current["company"], current["location"] = left, right
                elif not current["role"]:
                    current["role"], current["dates"] = left, right
                else:
                    current["bullets"].append({"text": " ".join(value for value in (left, right) if value), "spans": []})
        elif kind == "bullet":
            text = str(item.get("text", "")).strip()
            if text:
                if mode == "education":
                    current["coursework_lines"].append({"text": text, "spans": item.get("spans", [])})
                else:
                    current["bullets"].append({"text": text, "spans": item.get("spans", [])})
        else:
            text = str(item.get("text", "")).strip()
            if not text:
                continue
            if mode == "project" and not current["stack"]:
                current["stack"] = text.removeprefix("Tools:").strip()
            elif mode == "project":
                extra_stack = text.removeprefix("Tools:").strip()
                if extra_stack:
                    current["stack"] = f"{current['stack']}, {extra_stack}"
            elif mode == "education":
                coursework_text = re.sub(r"^Coursework\s*:\s*", "", text, flags=re.I)
                prefix_length = len(text) - len(coursework_text)
                spans = item.get("spans", [])
                if prefix_length and spans and "".join(span.get("text", "") for span in spans) == text:
                    remaining = []
                    cursor = 0
                    for span in spans:
                        span_text = span.get("text", "")
                        if cursor + len(span_text) > prefix_length:
                            clipped = span_text[max(0, prefix_length - cursor):]
                            if clipped:
                                remaining.append({"text": clipped, "bold": span.get("bold", False)})
                        cursor += len(span_text)
                    spans = remaining
                current["coursework_lines"].append({"text": coursework_text, "spans": spans})
            else:
                current["bullets"].append({"text": text, "spans": item.get("spans", [])})
    flush()
    if mode == "education":
        for entry in entries:
            entry["coursework"] = entry.get("coursework_lines", [])
    return entries


def _render_context(structure: Dict[str, Any]) -> Dict[str, Any]:
    parsed = ResumeStructure.model_validate(structure).model_dump()
    def tex(value: Any) -> str:
        return latex_escape(value)

    def text_with_spans(item: Dict[str, Any], value: str) -> str:
        return _render_spans(value, _component_spans(item, value) if value != item.get("text") else item.get("spans", []))

    def render_bullets(entry: Dict[str, Any]) -> List[str]:
        return [text_with_spans(item, str(item.get("text", ""))) for item in entry.get("bullets", []) if str(item.get("text", "")).strip()]

    raw_links = [parsed.get("linkedin"), parsed.get("github")]
    links = []
    for raw in raw_links:
        safe = validated_http_url(raw)
        if safe:
            split = urlsplit(safe)
            label = f"{split.hostname}{split.path}".rstrip("/")
            links.append({"href": safe, "label": tex(label)})

    skills = []
    for row in _section_items(parsed, "TECHNICAL SKILLS"):
        category = tex(row.get("left"))
        value = text_with_spans(row, str(row.get("right", "")))
        if category and value:
            skills.append({"category": category, "items": value})

    experience = _split_entries(_section_items(parsed, "EXPERIENCE"), "experience")
    projects = _split_entries(_section_items(parsed, "PROJECTS"), "project")
    education = _split_entries(_section_items(parsed, "EDUCATION"), "education")
    leadership = _split_entries(_section_items(parsed, "LEADERSHIP"), "leadership")

    for entry in experience:
        for key in ("role", "dates", "company", "location"):
            entry[key] = tex(entry.get(key))
        entry["bullets"] = render_bullets(entry)
    for entry in projects:
        for key in ("title", "dates", "stack"):
            entry[key] = tex(entry.get(key))
        entry["bullets"] = render_bullets(entry)
    for entry in education:
        for key in ("college", "years", "degree", "location"):
            entry[key] = tex(entry.get(key))
        entry["coursework"] = " ".join(
            _render_spans(str(line.get("text", "")), line.get("spans", []))
            for line in entry.get("coursework", []) if str(line.get("text", "")).strip()
        )
    for entry in leadership:
        for key in ("role", "dates", "company", "location"):
            entry[key] = tex(entry.get(key))
        entry["organization"] = entry["company"]
        entry["bullets"] = render_bullets(entry)

    summary_items = _section_items(parsed, "SUMMARY")
    summary = [text_with_spans(item, str(item.get("text") or f"{item.get('left', '')} {item.get('right', '')}")) for item in summary_items]
    contact_line = tex(" | ".join(parsed.get("contact_details", [])))
    by_title = {
        "SUMMARY": ("summary", summary),
        "TECHNICAL SKILLS": ("skills", skills),
        "EXPERIENCE": ("experience", experience),
        "PROJECTS": ("projects", projects),
        "EDUCATION": ("education", education),
        "LEADERSHIP": ("leadership", leadership),
    }
    display_titles = {
        "SUMMARY": "Summary", "TECHNICAL SKILLS": "Technical Skills", "EXPERIENCE": "Experience",
        "PROJECTS": "Projects", "EDUCATION": "Education", "LEADERSHIP": "Leadership",
    }
    section_blocks = []
    for section in parsed["sections"]:
        title = section["title"]
        kind, content = by_title.get(title, ("", []))
        if content:
            section_blocks.append({"kind": kind, "title": display_titles[title], "content": content})
    return {
        "name": tex(parsed["name"]),
        "contact_line": contact_line,
        "links": links,
        "headline": tex(parsed.get("headline", "")),
        "section_blocks": section_blocks,
        "skills": skills,
        "experience": experience,
        "projects": projects,
        "education": education,
        "leadership": leadership,
    }


def render_resume_tex(structure: Dict[str, Any]) -> str:
    if not TEMPLATE_PATH.is_file():
        raise ResumeLatexError("The generic resume template is missing.")
    environment = Environment(
        loader=FileSystemLoader(str(TEMPLATE_PATH.parent)),
        variable_start_string="<<",
        variable_end_string=">>",
        block_start_string="<%",
        block_end_string="%>",
        comment_start_string="<#",
        comment_end_string="#>",
        autoescape=False,
        undefined=StrictUndefined,
        keep_trailing_newline=True,
    )
    return environment.get_template(TEMPLATE_PATH.name).render(**_render_context(structure))


def compile_resume_pdf(structure: Dict[str, Any], timeout_seconds: int = 180) -> bytes:
    backend_root = TEMPLATE_PATH.parents[2]
    configured_engine = os.environ.get("TECTONIC_BIN", "").strip()
    local_engine = backend_root / "data" / "tools" / ("tectonic.exe" if os.name == "nt" else "tectonic")
    tectonic = configured_engine if configured_engine and Path(configured_engine).is_file() else (shutil.which("tectonic") or (str(local_engine) if local_engine.is_file() else None))
    pdftex = shutil.which("pdflatex")
    engine = tectonic or pdftex
    if not engine:
        raise ResumeLatexError("No LaTeX engine found. Install Tectonic or pdfLaTeX to export this resume.")

    tex_source = render_resume_tex(structure)
    with tempfile.TemporaryDirectory(prefix="recruitos-resume-") as temp_name:
        work = Path(temp_name)
        source = work / "resume.tex"
        source.write_text(tex_source, encoding="utf-8", newline="\n")
        if tectonic:
            command = [tectonic, "--untrusted", "--outdir", str(work), "--keep-logs", str(source)]
        else:
            command = [pdftex, "-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error", "-output-directory", str(work), str(source)]
        try:
            result = subprocess.run(command, cwd=work, capture_output=True, text=True, timeout=timeout_seconds, check=False)
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise ResumeLatexError(f"LaTeX compilation failed: {exc}") from exc
        pdf_path = work / "resume.pdf"
        if result.returncode != 0 or not pdf_path.is_file():
            details = (result.stdout + "\n" + result.stderr)[-3000:]
            raise ResumeLatexError("LaTeX compilation failed. " + details.strip())
        pdf_bytes = pdf_path.read_bytes()

    try:
        with pymupdf.open(stream=pdf_bytes, filetype="pdf") as pdf:
            if not 1 <= len(pdf) <= 2:
                raise ResumeLatexError(f"Resume content spans {len(pdf)} pages; expected one or two pages.")
            for page in pdf:
                if abs(page.rect.width - 595.276) > 2 or abs(page.rect.height - 841.89) > 2:
                    raise ResumeLatexError("LaTeX template did not produce A4 pages.")
    except pymupdf.FileDataError as exc:
        raise ResumeLatexError("LaTeX output was not a readable PDF.") from exc
    return pdf_bytes
