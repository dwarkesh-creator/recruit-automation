import base64
from email import message_from_bytes
from email.policy import default
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from fastapi import HTTPException

from app.api import gmail
from app.db.repository import AppRepository
from app.services import gmail_service


def test_build_message_encodes_pdf_attachment_for_gmail():
    raw = gmail_service._build_message(
        "recruiter@example.com", "Application", "Hello recruiter", ("resume.pdf", b"%PDF-test")
    )
    message = message_from_bytes(base64.urlsafe_b64decode(raw), policy=default)
    assert message["To"] == "recruiter@example.com"
    assert message["Subject"] == "Application"
    parts = list(message.iter_attachments())
    assert len(parts) == 1
    assert parts[0].get_filename() == "resume.pdf"
    assert parts[0].get_content() == b"%PDF-test"


@pytest.mark.asyncio
async def test_gmail_send_uses_mocked_google_endpoint(monkeypatch):
    captured = {}

    class Repo:
        def get_gmail_connection(self, _user_id):
            return {"credentials_ciphertext": "encrypted"}

        def get_resume_with_storage_key(self, _user_id, _resume_id):
            return {"file_type": "pdf", "file_name": "resume.pdf", "storage_key": "key"}

        def save_gmail_connection(self, *_args):
            pass

    async def fake_post(url, **kwargs):
        captured["url"] = url
        captured["kwargs"] = kwargs
        return httpx.Response(200, json={"id": "mock-message-id"}, request=httpx.Request("POST", url))

    async def access_token(_credentials):
        return "mock-access-token"

    monkeypatch.setattr(gmail_service, "get_repository", lambda: Repo())
    monkeypatch.setattr(gmail_service, "decrypt_credentials", lambda _ciphertext: {"access_token": "mock-access"})
    monkeypatch.setattr(gmail_service, "_valid_access_token", access_token)
    monkeypatch.setattr(gmail_service, "encrypt_credentials", lambda _credentials: "encrypted")
    monkeypatch.setattr(gmail_service, "read_decrypted_resume", lambda _key: b"%PDF-test")
    monkeypatch.setattr(gmail_service, "_post", fake_post)

    result = await gmail_service.send_gmail_message(3, "recruiter@example.com", "Hello", "Draft text", 8)
    assert result["id"] == "mock-message-id"
    assert captured["url"] == gmail_service.SEND_URL
    assert captured["kwargs"]["headers"]["Authorization"] == "Bearer mock-access-token"
    raw = captured["kwargs"]["json"]["raw"]
    message = message_from_bytes(base64.urlsafe_b64decode(raw), policy=default)
    assert list(message.iter_attachments())[0].get_filename() == "resume.pdf"


def test_repository_prevents_duplicate_job_send_and_enforces_daily_cap(tmp_path, monkeypatch):
    monkeypatch.setenv("SQLITE_DB_PATH", str(tmp_path / "mail-test.db"))
    repo = AppRepository(Path(tmp_path / "mail-test.db"))
    user = repo.create_user("test@example.com", "hash", "Test User")
    user_id = user["id"]
    assert repo.reserve_email_send(user_id, "job-0", daily_cap=20)["ok"] is True
    assert repo.reserve_email_send(user_id, "job-0", daily_cap=20)["reason"] == "send_in_progress"
    for index in range(1, 20):
        assert repo.reserve_email_send(user_id, f"job-{index}", daily_cap=20)["ok"] is True
    assert repo.reserve_email_send(user_id, "job-21", daily_cap=20)["reason"] == "daily_cap"


def test_send_endpoint_requires_explicit_confirmation(monkeypatch):
    class Repo:
        def get_gmail_connection(self, _user_id):
            return {"connected": True}

    monkeypatch.setattr(gmail, "get_repository", lambda: Repo())
    payload = gmail.SendEmailRequest(
        job_key="job-key", to_email="to@example.com", subject="Subject", body="Body", confirmed=False
    )
    with pytest.raises(HTTPException) as raised:
        import asyncio
        asyncio.run(gmail.send_email(payload, {"id": 1}))
    assert raised.value.status_code == 400


def test_oauth_connect_requests_only_gmail_send(monkeypatch):
    class Repo:
        def create_gmail_oauth_state(self, *_args):
            pass

    monkeypatch.setattr(gmail, "get_repository", lambda: Repo())
    monkeypatch.setattr(gmail, "get_required_env", lambda name: {
        "GOOGLE_CLIENT_ID": "mock-client-id",
        "GOOGLE_OAUTH_REDIRECT_URI": "http://localhost:8000/api/v1/gmail/callback",
    }[name])
    result = gmail.connect_gmail({"id": 5})
    params = parse_qs(urlparse(result["authorization_url"]).query)
    assert params["scope"] == [gmail_service.GMAIL_SEND_SCOPE]
    assert params["access_type"] == ["offline"]


def test_confirmed_send_calls_only_mocked_gmail_service(monkeypatch):
    calls = []

    class Repo:
        def get_gmail_connection(self, _user_id):
            return {"connected": True}

        def save_email_draft(self, _user_id, draft):
            return draft

        def reserve_email_send(self, _user_id, _job_key, daily_cap):
            assert daily_cap == 20
            return {"ok": True}

        def finish_email_send(self, _user_id, _job_key, status, _error=None):
            assert status == "sent"
            return "2026-12-31T12:00:00+00:00"

    async def fake_send(*args):
        calls.append(args)
        return {"id": "mock-message-id"}

    monkeypatch.setattr(gmail, "get_repository", lambda: Repo())
    monkeypatch.setattr(gmail, "send_gmail_message", fake_send)
    payload = gmail.SendEmailRequest(
        job_key="job-key", to_email="to@example.com", subject="Subject", body="Body", confirmed=True
    )
    import asyncio
    result = asyncio.run(gmail.send_email(payload, {"id": 1}))
    assert result["status"] == "sent"
    assert calls and calls[0][0] == 1
