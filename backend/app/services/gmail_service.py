"""Gmail send-only OAuth token handling and RFC 822 message delivery."""

import base64
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import json
import re
from typing import Any, Dict, Optional

import httpx

from app.core.env_loader import get_required_env
from app.db.repository import get_repository
from app.services.resume_storage import get_fernet, read_decrypted_resume

GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send"
TOKEN_URL = "https://oauth2.googleapis.com/token"
SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"


def encrypt_credentials(credentials: Dict[str, Any]) -> str:
    return get_fernet().encrypt(json.dumps(credentials).encode("utf-8")).decode("ascii")


def decrypt_credentials(ciphertext: str) -> Dict[str, Any]:
    return json.loads(get_fernet().decrypt(ciphertext.encode("ascii")).decode("utf-8"))


async def _post(url: str, **kwargs) -> httpx.Response:
    async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=5.0)) as client:
        return await client.post(url, **kwargs)


async def _valid_access_token(credentials: Dict[str, Any]) -> str:
    if credentials.get("access_token") and float(credentials.get("expires_at", 0)) > datetime.now(timezone.utc).timestamp() + 60:
        return credentials["access_token"]
    refresh_token = credentials.get("refresh_token")
    if not refresh_token:
        raise ValueError("Gmail connection expired. Disconnect and connect Gmail again.")
    try:
        response = await _post(
            TOKEN_URL,
            data={
                "client_id": get_required_env("GOOGLE_CLIENT_ID"),
                "client_secret": get_required_env("GOOGLE_CLIENT_SECRET"),
                "refresh_token": refresh_token,
                "grant_type": "refresh_token",
            },
        )
    except httpx.RequestError as exc:
        raise ValueError("Gmail access token could not be refreshed. Try again.") from exc
    if response.status_code >= 400:
        raise ValueError("Gmail connection expired. Disconnect and connect Gmail again.")
    token = response.json()
    credentials.update(token)
    credentials["refresh_token"] = token.get("refresh_token") or refresh_token
    credentials["expires_at"] = datetime.now(timezone.utc).timestamp() + int(token.get("expires_in", 3600))
    return credentials["access_token"]


def _build_message(to_email: str, subject: str, body: str, attachment: Optional[tuple] = None) -> str:
    if len(to_email) > 320 or not re.fullmatch(r"[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+", to_email):
        raise ValueError("Enter a valid recipient email.")
    if not subject.strip() or len(subject) > 998:
        raise ValueError("Subject is required and must be under 999 characters.")
    if not body.strip() or len(body) > 100_000:
        raise ValueError("Body is required and must be under 100,000 characters.")
    message = EmailMessage()
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(body)
    if attachment:
        filename, pdf_bytes = attachment
        message.add_attachment(pdf_bytes, maintype="application", subtype="pdf", filename=filename)
    return base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")


async def send_gmail_message(user_id: int, to_email: str, subject: str, body: str, resume_id: Optional[int]) -> Dict[str, Any]:
    repo = get_repository()
    connection = repo.get_gmail_connection(user_id)
    if not connection:
        raise ValueError("Connect Gmail before sending.")
    credentials = decrypt_credentials(connection["credentials_ciphertext"])
    token = await _valid_access_token(credentials)
    if credentials.get("expires_at"):
        repo.save_gmail_connection(user_id, encrypt_credentials(credentials))

    attachment = None
    if resume_id is not None:
        record = repo.get_resume_with_storage_key(user_id, resume_id)
        if not record:
            raise ValueError("Selected resume is no longer available.")
        if record["file_type"].lower() != "pdf":
            raise ValueError("Only PDF resumes can be attached.")
        attachment = (record["file_name"], read_decrypted_resume(record["storage_key"]))
    raw = _build_message(to_email, subject, body, attachment)
    try:
        response = await _post(
            SEND_URL,
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json={"raw": raw},
        )
    except httpx.RequestError as exc:
        # Delivery may have happened before the connection failed. Caller leaves the job locked.
        raise ConnectionError("Gmail did not confirm delivery. Check Sent in Gmail before trying again.") from exc
    if response.status_code < 200 or response.status_code >= 300:
        detail = "Gmail rejected the message. Your draft is still saved."
        try:
            message = response.json().get("error", {}).get("message")
            if message:
                detail = f"Gmail rejected the message: {str(message)[:240]}"
        except (ValueError, AttributeError):
            pass
        raise RuntimeError(detail)
    return response.json()
