"""
Password hashing (bcrypt) and JWT token helpers.
"""

from datetime import datetime, timedelta, timezone

import bcrypt
from jose import JWTError, jwt

from app.config import settings

# ── Password hashing (bcrypt, used directly) ──────────────────────────────
# We call the bcrypt library directly rather than via passlib: passlib 1.7.4
# is incompatible with bcrypt >= 4.1 / 5.x (its backend detection raises).


def _pw_bytes(plain: str) -> bytes:
    """Encode to bytes, truncated to bcrypt's 72-byte limit.

    bcrypt only considers the first 72 bytes anyway; truncating here avoids a
    ValueError on longer inputs while keeping behaviour identical.
    """
    return plain.encode("utf-8")[:72]


def hash_password(plain: str) -> str:
    """Hash a plain-text password with bcrypt."""
    return bcrypt.hashpw(_pw_bytes(plain), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    """Check a plain-text password against its bcrypt hash."""
    try:
        return bcrypt.checkpw(_pw_bytes(plain), hashed.encode("utf-8"))
    except (ValueError, TypeError):
        return False


# ── JWT helpers ──────────────────────────────────────────────────────────

def create_access_token(data: dict, expires_delta: timedelta | None = None) -> str:
    """Create a short-lived access token (default 15 min)."""
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta
        or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire, "type": "access"})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(data: dict, remember: bool = False) -> str:
    """Create a long-lived refresh token.

    7 days by default; ``REFRESH_TOKEN_EXPIRE_DAYS_REMEMBER`` (30) when the
    user ticked "Remember me".
    """
    to_encode = data.copy()
    days = (
        settings.REFRESH_TOKEN_EXPIRE_DAYS_REMEMBER
        if remember
        else settings.REFRESH_TOKEN_EXPIRE_DAYS
    )
    expire = datetime.now(timezone.utc) + timedelta(days=days)
    to_encode.update({"exp": expire, "type": "refresh"})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_email_token(data: dict, purpose: str, expires_hours: int) -> str:
    """Create a single-purpose token for email verification or password reset.

    ``purpose`` is stored as the token "type" ("verify" or "reset") so a
    verification link can't be used to reset a password and vice-versa.
    """
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(hours=expires_hours)
    to_encode.update({"exp": expire, "type": purpose})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> dict | None:
    """Decode and validate a JWT.  Returns the payload dict, or None on failure."""
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        return payload
    except JWTError:
        return None
