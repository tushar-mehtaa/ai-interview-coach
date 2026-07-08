"""
SQLAlchemy ORM models.
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Unicode,
    UnicodeText,
    Uuid,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class User(Base):
    """Registered user account."""

    __tablename__ = "users"

    # SQL Server permits only ONE NULL in a normal unique index, so a plain
    # unique constraint on the (nullable) google_sub column would reject every
    # non-Google signup after the first. A filtered unique index — enforcing
    # uniqueness only over non-NULL values — is the portable fix (the dialect
    # kwargs are simply ignored on databases that don't need it).
    __table_args__ = (
        Index(
            "ix_users_google_sub",
            "google_sub",
            unique=True,
            mssql_where=text("google_sub IS NOT NULL"),
            postgresql_where=text("google_sub IS NOT NULL"),
            sqlite_where=text("google_sub IS NOT NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    email: Mapped[str] = mapped_column(
        String(255), unique=True, nullable=False, index=True
    )
    # Null for accounts created via Google sign-in (they have no local password).
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    full_name: Mapped[str | None] = mapped_column(Unicode(100), nullable=True)
    avatar_url: Mapped[str | None] = mapped_column(String(512), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    # Set True once the user clicks the email-verification link (or signs in
    # with Google, whose email is already verified).
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Google "sub" (subject) claim — links a Google identity to this account.
    # Uniqueness is enforced by the filtered index in __table_args__ above.
    google_sub: Mapped[str | None] = mapped_column(String(255), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    interviews: Mapped[list["Interview"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def __repr__(self) -> str:
        return f"<User {self.email}>"


class Interview(Base):
    """One mock-interview session belonging to a user."""

    __tablename__ = "interviews"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title: Mapped[str] = mapped_column(Unicode(200), nullable=False)
    # Track: behavioral | technical | system-design | role-specific  (Phase 3).
    interview_type: Mapped[str] = mapped_column(
        String(40), default="behavioral", nullable=False
    )
    difficulty: Mapped[str] = mapped_column(
        String(20), default="medium", nullable=False
    )
    # Target role/level the questions are tailored to, e.g. "Senior Backend Engineer".
    role: Mapped[str | None] = mapped_column(Unicode(150), nullable=True)

    # active | completed
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)

    # Session-level summary produced when the interview ends (Phase 2).
    overall_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    summary: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    # Full structured end-of-session report (strengths/weaknesses/focus) as JSON.
    report_json: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
    completed_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    user: Mapped["User"] = relationship(back_populates="interviews")
    messages: Mapped[list["Message"]] = relationship(
        back_populates="interview",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Message.created_at",
    )

    def __repr__(self) -> str:
        return f"<Interview {self.title!r} ({self.status})>"


class Message(Base):
    """A single turn within an interview (question, answer, or system note)."""

    __tablename__ = "messages"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    interview_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True),
        ForeignKey("interviews.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    # user | assistant | system
    role: Mapped[str] = mapped_column(String(20), nullable=False)
    content: Mapped[str] = mapped_column(UnicodeText, nullable=False)

    # Per-answer scoring (Phase 2) — only populated on graded 'user' answers.
    overall_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # JSON blob: rubric breakdown + suggestions (kept as text for portability).
    feedback_json: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )

    interview: Mapped["Interview"] = relationship(back_populates="messages")

    def __repr__(self) -> str:
        return f"<Message {self.role} #{self.id}>"
