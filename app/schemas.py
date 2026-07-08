"""
Pydantic schemas for request validation and response serialisation.
"""

import re
import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, field_validator


# ── Helpers ──────────────────────────────────────────────────────────────

_PW_MIN = 8
_PW_RE_UPPER = re.compile(r"[A-Z]")
_PW_RE_LOWER = re.compile(r"[a-z]")
_PW_RE_DIGIT = re.compile(r"\d")


def _validate_password(v: str) -> str:
    """Enforce password policy: ≥8 chars, 1 upper, 1 lower, 1 digit."""
    if len(v) < _PW_MIN:
        raise ValueError(f"Password must be at least {_PW_MIN} characters.")
    if not _PW_RE_UPPER.search(v):
        raise ValueError("Password must contain at least one uppercase letter.")
    if not _PW_RE_LOWER.search(v):
        raise ValueError("Password must contain at least one lowercase letter.")
    if not _PW_RE_DIGIT.search(v):
        raise ValueError("Password must contain at least one digit.")
    return v


# ── Request schemas ──────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    full_name: str | None = None

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_password(v)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    remember_me: bool = False


class RefreshRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v: str) -> str:
        return _validate_password(v)


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class GoogleAuthRequest(BaseModel):
    # The Google ID token (a JWT) produced by Google Identity Services in the browser.
    credential: str
    remember_me: bool = False


# ── Response schemas ─────────────────────────────────────────────────────

class UserResponse(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str | None
    avatar_url: str | None = None
    is_active: bool
    is_verified: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    """Returned on successful register / login / Google sign-in."""
    user: UserResponse
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class TokenResponse(BaseModel):
    """Returned on token refresh."""
    access_token: str
    token_type: str = "bearer"


class MessageResponse(BaseModel):
    message: str
