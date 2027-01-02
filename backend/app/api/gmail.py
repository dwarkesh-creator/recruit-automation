"""Explicit, authenticated, Gmail send-only OAuth and per-job email drafts."""

from datetime import datetime, timedelta, timezone
import hashlib
import secrets
from typing import Any, Dict, Optional
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

from app.core.env_loader import get_required_env
from app.db.repository import get_repository
from app.services.auth_service import get_current_user
from app.services.gmail_service import GMAIL_SEND_SCOPE, TOKEN_URL, encrypt_credentials, send_gmail_message

gmail_router = APIRouter()
FRONTEND_URL_DEFAULT = "http://localhost:3000"


class EmailDraftRequest(BaseModel):
    job_key: str = Field(min_length=1, max_length=1000)
    to_email: str = Field(default="", max_length=320)
    subject: str = Field(default="", max_length=998)
    body: str = Field(default="", max_length=100_000)
    resume_id: Optional[int] = None


class SendEmailRequest(EmailDraftRequest):
    confirmed: bool


def _frontend_url() -> str:
    from app.core.env_loader import load_backend_env
    import os
    load_backend_env()
    return os.environ.get("FRONTEND_BASE_URL", FRONTEND_URL_DEFAULT).rstrip("/")


@gmail_router.post("/gmail/connect")
def connect_gmail(current_user: Dict[str, Any] = Depends(get_current_user)):
    client_id = get_required_env("GOOGLE_CLIENT_ID")
    redirect_uri = get_required_env("GOOGLE_OAUTH_REDIRECT_URI")
    state = secrets.token_urlsafe(32)
    state_hash = hashlib.sha256(state.encode()).hexdigest()
    expiry = (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()
    get_repository().create_gmail_oauth_state(state_hash, current_user["id"], expiry)
    query = urlencode({
        "client_id": client_id,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": GMAIL_SEND_SCOPE,
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "false",
        "state": state,
    })
    return {"authorization_url": f"https://accounts.google.com/o/oauth2/v2/auth?{query}"}


@gmail_router.get("/gmail/callback")
async def gmail_callback(code: Optional[str] = None, state: Optional[str] = None, error: Optional[str] = None):
    if not state:
        return RedirectResponse(f"{_frontend_url()}/?gmail=error", status_code=303)
    user_id = get_repository().consume_gmail_oauth_state(hashlib.sha256(state.encode()).hexdigest())
    if not user_id:
        return RedirectResponse(f"{_frontend_url()}/?gmail=error", status_code=303)
    if error or not code:
        return RedirectResponse(f"{_frontend_url()}/?gmail=cancelled", status_code=303)
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=5.0)) as client:
            response = await client.post(
                TOKEN_URL,
                data={
                    "code": code,
                    "client_id": get_required_env("GOOGLE_CLIENT_ID"),
                    "client_secret": get_required_env("GOOGLE_CLIENT_SECRET"),
                    "redirect_uri": get_required_env("GOOGLE_OAUTH_REDIRECT_URI"),
                    "grant_type": "authorization_code",
                },
            )
        if response.status_code >= 400:
            raise ValueError("Google token exchange failed")
        credentials = response.json()
        returned_scopes = set(str(credentials.get("scope", "")).split())
        if returned_scopes != {GMAIL_SEND_SCOPE} or not credentials.get("access_token"):
            raise ValueError("Google did not grant only the requested Gmail send scope")
        existing = get_repository().get_gmail_connection(user_id)
        if not credentials.get("refresh_token") and existing:
            from app.services.gmail_service import decrypt_credentials
            credentials["refresh_token"] = decrypt_credentials(existing["credentials_ciphertext"]).get("refresh_token")
        credentials["expires_at"] = datetime.now(timezone.utc).timestamp() + int(credentials.get("expires_in", 3600))
        if not credentials.get("refresh_token"):
            raise ValueError("Google did not return a refresh token")
        get_repository().save_gmail_connection(user_id, encrypt_credentials(credentials))
    except Exception:
        return RedirectResponse(f"{_frontend_url()}/?gmail=error", status_code=303)
    return RedirectResponse(f"{_frontend_url()}/?gmail=connected", status_code=303)


@gmail_router.get("/gmail/status")
def gmail_status(current_user: Dict[str, Any] = Depends(get_current_user)):
    return {"connected": bool(get_repository().get_gmail_connection(current_user["id"]))}


@gmail_router.delete("/gmail/connection")
def disconnect_gmail(current_user: Dict[str, Any] = Depends(get_current_user)):
    get_repository().delete_gmail_connection(current_user["id"])
    return {"connected": False}


@gmail_router.get("/email-drafts")
def get_email_draft(job_key: str = Query(min_length=1, max_length=1000), current_user: Dict[str, Any] = Depends(get_current_user)):
    repo = get_repository()
    return {"draft": repo.get_email_draft(current_user["id"], job_key), "send_status": repo.get_email_send_status(current_user["id"], job_key)}


@gmail_router.put("/email-drafts")
def save_email_draft(payload: EmailDraftRequest, current_user: Dict[str, Any] = Depends(get_current_user)):
    saved = get_repository().save_email_draft(current_user["id"], payload.model_dump())
    return {"draft": saved}


@gmail_router.post("/email-drafts/send")
async def send_email(payload: SendEmailRequest, current_user: Dict[str, Any] = Depends(get_current_user)):
    if not payload.confirmed:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Review and confirm this email before sending.")
    repo = get_repository()
    if not repo.get_gmail_connection(current_user["id"]):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Gmail is not connected.")
    repo.save_email_draft(current_user["id"], payload.model_dump(exclude={"confirmed"}))
    reservation = repo.reserve_email_send(current_user["id"], payload.job_key, daily_cap=20)
    if not reservation["ok"]:
        if reservation["reason"] == "daily_cap":
            raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Daily send limit reached (20 emails).")
        detail = "This job was already emailed." if reservation["reason"] == "already_sent" else "A send is already in progress or its outcome is unconfirmed. Check Gmail before retrying."
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail)
    try:
        result = await send_gmail_message(
            current_user["id"], payload.to_email, payload.subject, payload.body, payload.resume_id
        )
    except ConnectionError as exc:
        repo.finish_email_send(current_user["id"], payload.job_key, "uncertain", str(exc))
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except (ValueError, RuntimeError) as exc:
        repo.finish_email_send(current_user["id"], payload.job_key, "failed", str(exc))
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except Exception as exc:
        repo.finish_email_send(current_user["id"], payload.job_key, "uncertain", "Gmail delivery could not be confirmed.")
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Gmail delivery could not be confirmed. Check Sent before retrying.") from exc
    sent_at = repo.finish_email_send(current_user["id"], payload.job_key, "sent")
    return {"status": "sent", "sent_at": sent_at, "gmail_message_id": result.get("id")}
