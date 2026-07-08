"""
Centralised configuration — reads from .env via Pydantic BaseSettings.
"""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """All environment variables the app needs.  Pydantic will raise
    immediately on startup if a required var is missing or mis-typed."""

    # ── Gemini AI ──
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"

    # ── PostgreSQL ──
    DATABASE_URL: str = "postgresql+asyncpg://postgres:password@localhost:5432/ira_coach"

    # ── JWT ──
    JWT_SECRET_KEY: str = "change-me-in-production-use-a-64-char-random-string"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    REFRESH_TOKEN_EXPIRE_DAYS_REMEMBER: int = 30  # used when "Remember me" is ON

    # ── Frontend / URLs ──
    FRONTEND_URL: str = "http://localhost:5173"

    # ── Google Sign-In ──
    GOOGLE_CLIENT_ID: str = ""

    # ── Email (SMTP) ──
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "IRA <no-reply@example.com>"
    SMTP_STARTTLS: bool = True

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"
        extra = "ignore"          # silently ignore any extra vars in .env

    @property
    def email_enabled(self) -> bool:
        """True when SMTP is configured; otherwise email runs in dev/console mode."""
        return bool(self.SMTP_HOST)

    @property
    def google_enabled(self) -> bool:
        """True when a Google OAuth client ID is set."""
        return bool(self.GOOGLE_CLIENT_ID)


settings = Settings()
