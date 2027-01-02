import pytest

from app.services.resume_tailoring import (
    BulletEdit,
    GeminiResumeOutput,
    generate_tailored_resume,
    validate_model_output,
)


def _parsed_resume():
    return {
        "raw_text": "Alex Example\nalex@example.test\nBuilt a Python API.",
        "email": "alex@example.test",
        "phone": None,
        "skills": ["Python"],
        "summary_lines": [],
        "experience": ["Built a Python API."],
        "projects": [],
        "education_hints": {},
        "links": {},
    }


def test_model_validator_rejects_unsupported_skill():
    output = GeminiResumeOutput(
        skills=["Python", "Kubernetes"],
        section_order=["SKILLS", "EXPERIENCE"],
        experience=[BulletEdit(source_index=0, text="Built a Python API.")],
        projects=[],
    )
    with pytest.raises(ValueError, match="unsupported skill"):
        validate_model_output(output, _parsed_resume(), [])


def test_model_validator_rejects_added_number():
    output = GeminiResumeOutput(
        skills=["Python"],
        section_order=["SKILLS", "EXPERIENCE"],
        experience=[BulletEdit(source_index=0, text="Built 10 Python APIs.")],
        projects=[],
    )
    with pytest.raises(ValueError, match="date, quantity, or metric"):
        validate_model_output(output, _parsed_resume(), [])


@pytest.mark.asyncio
async def test_gemini_generation_is_mocked_and_receives_redacted_resume(monkeypatch):
    captured = {}

    def fake_model_call(_api_key, _model, prompt):
        captured["prompt"] = prompt
        return GeminiResumeOutput(
            skills=["Python"],
            section_order=["EXPERIENCE", "SKILLS"],
            experience=[BulletEdit(source_index=0, text="Built a Python API.")],
            projects=[],
        )

    monkeypatch.setenv("GEMINI_API_KEY", "test-key-only")
    monkeypatch.setenv("GEMINI_MODEL", "gemini-test-flash")
    monkeypatch.setattr("app.services.resume_tailoring._model_call", fake_model_call)
    from app.services import resume_tailoring
    resume_tailoring._CACHE.clear()
    result = await generate_tailored_resume(
        user_id=11,
        parsed_resume=_parsed_resume(),
        profile={"full_name": "Alex Example", "email": "alex@example.test", "technical_skills": []},
        job={"title": "Python Engineer", "required_skills": ["Python"], "description": "Build Python APIs."},
        confirmed_keywords=[],
        consent=True,
    )
    assert result["gemini_used"] is True
    assert "Alex Example" not in captured["prompt"]
    assert "alex@example.test" not in captured["prompt"]
    assert "Alex Example" in result["tailored_text"]


@pytest.mark.asyncio
async def test_gemini_is_not_called_without_consent(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key-only")
    monkeypatch.setattr("app.services.resume_tailoring._model_call", lambda *_args: pytest.fail("Gemini must not be called"))
    from app.services.resume_tailoring import generate_tailored_resume
    with pytest.raises(ValueError, match="consent"):
        await generate_tailored_resume(
            user_id=12, parsed_resume=_parsed_resume(), profile={},
            job={"title": "Python Engineer", "required_skills": ["Python"]},
            confirmed_keywords=[], consent=False,
        )
