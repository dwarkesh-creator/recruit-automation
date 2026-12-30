"""
User auth, profile, onboarding, and data-deletion endpoints (Phase 1).
Every protected route verifies the authenticated user via get_current_user.
"""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import BaseModel, EmailStr, Field

from app.db.repository import get_repository
from app.services.auth_service import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.services.resume_storage import delete_encrypted_file

auth_router = APIRouter()
profile_router = APIRouter()
account_router = APIRouter()


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    full_name: str = Field(..., min_length=1, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=32)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    degree: Optional[str] = None
    specialization: Optional[str] = None
    institution: Optional[str] = None
    cgpa: Optional[float] = Field(default=None, ge=0, le=10)
    graduation_year: Optional[int] = Field(default=None, ge=2000, le=2035)
    technical_skills: Optional[List[str]] = None
    preferences: Optional[Dict[str, Any]] = None
    onboarding_completed: Optional[bool] = None


@auth_router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest):
    repo = get_repository()
    existing = repo.get_user_by_email(payload.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered.",
        )
    pw_hash = hash_password(payload.password)
    user = repo.create_user(
        email=payload.email,
        password_hash=pw_hash,
        full_name=payload.full_name,
        phone=payload.phone,
    )
    return {
        "id": user["id"],
        "email": user["email"],
        "full_name": user["full_name"],
        "is_active": bool(user["is_active"]),
    }


@auth_router.post("/login")
def login(form_data: OAuth2PasswordRequestForm = Depends()):
    repo = get_repository()
    user = repo.get_user_by_email(form_data.username)
    if not user or not verify_password(form_data.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.get("is_active"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Inactive account.",
        )
    token = create_access_token(user_id=user["id"], email=user["email"])
    profile = repo.get_profile(user["id"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "onboarding_completed": profile.get("onboarding_completed", False),
    }


@auth_router.get("/me")
def get_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    profile = get_repository().get_profile(current_user["id"])
    return {
        **current_user,
        "onboarding_completed": profile.get("onboarding_completed", False),
    }


@auth_router.post("/delete")
def delete_account_and_data(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Delete the user's encrypted resumes, profile, saved jobs, swipes, and account."""
    storage_keys = get_repository().wipe_user_data(current_user["id"], delete_account=True)
    for key in storage_keys:
        delete_encrypted_file(key)
    return {
        "deleted": True,
        "account_deleted": True,
        "resumes_removed": len(storage_keys),
    }


@profile_router.get("/profile")
def get_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    return get_repository().get_profile(current_user["id"])


@profile_router.post("/profile", status_code=status.HTTP_200_OK)
def save_profile(
    payload: ProfileUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    update_dict = payload.model_dump(exclude_unset=True)
    return get_repository().upsert_profile(current_user["id"], update_dict)


@account_router.delete("/data")
def delete_my_data(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Wipe all personal data and encrypted resumes while keeping the login account."""
    storage_keys = get_repository().wipe_user_data(current_user["id"], delete_account=False)
    for key in storage_keys:
        delete_encrypted_file(key)
    return {
        "deleted": True,
        "account_deleted": False,
        "resumes_removed": len(storage_keys),
    }
