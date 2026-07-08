"""
Authentication API router — /api/auth/*

Endpoints:
  POST /register              – create an account, email a verification link
  POST /login                 – sign in, get access + refresh tokens
  POST /google                – sign in / sign up with a Google ID token
  POST /refresh               – exchange a refresh token for a new access token
  GET  /me                    – return the current user (protected)
  POST /logout                – no-op server-side, the client clears tokens
  POST /verify-email          – confirm an email with a verification token
  POST /resend-verification   – re-send the verification email
  POST /forgot-password       – email a password-reset link
  POST /reset-password        – set a new password using a reset token
"""

import uuid

from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.dependencies import get_current_user
from app.auth.email import send_password_reset_email, send_verification_email
from app.auth.security import (
    create_access_token,
    create_email_token,
    create_refresh_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.config import settings
from app.database import get_db
from app.models import User
from app.schemas import (
    AuthResponse,
    ForgotPasswordRequest,
    GoogleAuthRequest,
    LoginRequest,
    MessageResponse,
    RefreshRequest,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    TokenResponse,
    UserResponse,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

VERIFY_TOKEN_HOURS = 24
RESET_TOKEN_HOURS = 1


def _make_tokens(user: User, remember: bool = False) -> tuple[str, str]:
    """Generate an access + refresh token pair for a user."""
    data = {"sub": str(user.id)}
    return create_access_token(data), create_refresh_token(data, remember=remember)


async def _get_user_by_email(db: AsyncSession, email: str) -> User | None:
    result = await db.execute(select(User).where(User.email == email.lower()))
    return result.scalar_one_or_none()


# ── Register ─────────────────────────────────────────────────────────────

@router.post(
    "/register",
    response_model=AuthResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new user account",
    responses={
        409: {"description": "Email already registered"},
        422: {"description": "Validation error (weak password, bad email)"},
    },
)
async def register(
    body: RegisterRequest,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    if await _get_user_by_email(db, body.email):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=body.email.lower(),
        password_hash=hash_password(body.password),
        full_name=body.full_name,
        is_verified=False,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    # Email a verification link (sent after the response via a background task).
    token = create_email_token({"sub": str(user.id)}, "verify", VERIFY_TOKEN_HOURS)
    background.add_task(send_verification_email, user.email, token)

    access, refresh = _make_tokens(user)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        access_token=access,
        refresh_token=refresh,
    )


# ── Login ────────────────────────────────────────────────────────────────

@router.post(
    "/login",
    response_model=AuthResponse,
    summary="Sign in with email and password",
    responses={401: {"description": "Invalid credentials"}},
)
async def login(body: LoginRequest, db: AsyncSession = Depends(get_db)):
    user = await _get_user_by_email(db, body.email)

    # Generic message — don't reveal whether the email exists.
    invalid = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid email or password.",
    )
    if user is None or user.password_hash is None:
        # No local password → either no such user, or a Google-only account.
        raise invalid
    if not verify_password(body.password, user.password_hash):
        raise invalid
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    access, refresh = _make_tokens(user, remember=body.remember_me)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        access_token=access,
        refresh_token=refresh,
    )


# ── Google sign-in ───────────────────────────────────────────────────────

@router.post(
    "/google",
    response_model=AuthResponse,
    summary="Sign in or sign up with a Google ID token",
    responses={
        400: {"description": "Google sign-in not configured"},
        401: {"description": "Invalid Google credential"},
    },
)
async def google_login(body: GoogleAuthRequest, db: AsyncSession = Depends(get_db)):
    if not settings.google_enabled:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google sign-in is not configured on the server.",
        )

    # Verify the ID token's signature, audience (our client ID) and issuer.
    try:
        info = google_id_token.verify_oauth2_token(
            body.credential,
            google_requests.Request(),
            settings.GOOGLE_CLIENT_ID,
        )
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google credential.",
        )

    email = (info.get("email") or "").lower()
    sub = info.get("sub")
    if not email or not sub:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account did not provide an email.",
        )

    # Match by Google id first, then fall back to email (to link existing accounts).
    result = await db.execute(select(User).where(User.google_sub == sub))
    user = result.scalar_one_or_none()
    if user is None:
        user = await _get_user_by_email(db, email)

    if user is None:
        user = User(
            email=email,
            password_hash=None,
            full_name=info.get("name"),
            avatar_url=info.get("picture"),
            google_sub=sub,
            is_verified=True,  # Google has already verified the email
        )
        db.add(user)
    else:
        # Link / refresh Google details on an existing account.
        user.google_sub = user.google_sub or sub
        user.avatar_url = user.avatar_url or info.get("picture")
        user.is_verified = True

    await db.commit()
    await db.refresh(user)

    access, refresh = _make_tokens(user, remember=body.remember_me)
    return AuthResponse(
        user=UserResponse.model_validate(user),
        access_token=access,
        refresh_token=refresh,
    )


# ── Refresh ──────────────────────────────────────────────────────────────

@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Get a new access token using a refresh token",
    responses={401: {"description": "Invalid or expired refresh token"}},
)
async def refresh_token(body: RefreshRequest, db: AsyncSession = Depends(get_db)):
    payload = decode_token(body.refresh_token)
    bad = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired refresh token.",
    )
    if payload is None or payload.get("type") != "refresh":
        raise bad

    try:
        user_id = uuid.UUID(payload.get("sub", ""))
    except ValueError:
        raise bad

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise bad

    return TokenResponse(access_token=create_access_token({"sub": str(user.id)}))


# ── Me ───────────────────────────────────────────────────────────────────

@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get the current authenticated user",
)
async def me(user: User = Depends(get_current_user)):
    return UserResponse.model_validate(user)


# ── Logout ───────────────────────────────────────────────────────────────

@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Log out (client should discard tokens)",
)
async def logout():
    # Stateless JWT — the client simply discards the tokens.
    # A future iteration could add a refresh-token blocklist (e.g. in Redis).
    return MessageResponse(message="Logged out. Please discard your tokens.")


# ── Email verification ─────────────────────────────────────────────────────

@router.post(
    "/verify-email",
    response_model=MessageResponse,
    summary="Confirm an email address with a verification token",
    responses={400: {"description": "Invalid or expired verification link"}},
)
async def verify_email(
    token: str = Body(..., embed=True),
    db: AsyncSession = Depends(get_db),
):
    payload = decode_token(token)
    if payload is None or payload.get("type") != "verify":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification link.",
        )
    try:
        user_id = uuid.UUID(payload.get("sub", ""))
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification link.",
        )

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification link.",
        )

    if not user.is_verified:
        user.is_verified = True
        await db.commit()
    return MessageResponse(message="Email verified. You're all set!")


@router.post(
    "/resend-verification",
    response_model=MessageResponse,
    summary="Re-send the email verification link",
)
async def resend_verification(
    body: ResendVerificationRequest,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    user = await _get_user_by_email(db, body.email)
    if user and not user.is_verified:
        token = create_email_token({"sub": str(user.id)}, "verify", VERIFY_TOKEN_HOURS)
        background.add_task(send_verification_email, user.email, token)
    # Always generic — don't reveal which emails are registered.
    return MessageResponse(message="If that account exists and is unverified, a link is on its way.")


# ── Password reset ─────────────────────────────────────────────────────────

@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    summary="Email a password-reset link",
)
async def forgot_password(
    body: ForgotPasswordRequest,
    background: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
):
    user = await _get_user_by_email(db, body.email)
    # Only password accounts can reset; Google-only accounts have no password.
    if user and user.password_hash is not None:
        token = create_email_token({"sub": str(user.id)}, "reset", RESET_TOKEN_HOURS)
        background.add_task(send_password_reset_email, user.email, token)
    return MessageResponse(message="If that email is registered, a reset link is on its way.")


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    summary="Set a new password using a reset token",
    responses={400: {"description": "Invalid or expired reset link"}},
)
async def reset_password(body: ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    payload = decode_token(body.token)
    if payload is None or payload.get("type") != "reset":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired reset link.",
        )
    try:
        user_id = uuid.UUID(payload.get("sub", ""))
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reset link.",
        )

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reset link.",
        )

    user.password_hash = hash_password(body.new_password)
    user.is_verified = True  # proving email access also verifies the address
    await db.commit()
    return MessageResponse(message="Password updated. You can now sign in.")
