"""
Pydantic schemas for the interview / session API.
"""

import json
import uuid
from datetime import datetime

from pydantic import BaseModel, Field

INTERVIEW_TYPES = {"behavioral", "technical", "system-design", "role-specific", "coding"}
DIFFICULTIES = {"easy", "medium", "hard"}


class RunCodeRequest(BaseModel):
    language: str
    code: str = Field(min_length=1)
    stdin: str = ""


# ── Requests ─────────────────────────────────────────────────────────────

class InterviewCreate(BaseModel):
    interview_type: str = "behavioral"
    difficulty: str = "medium"
    role: str | None = None
    title: str | None = None  # auto-generated if omitted


class AnswerRequest(BaseModel):
    content: str = Field(min_length=1)


# ── Responses ────────────────────────────────────────────────────────────

class MessageOut(BaseModel):
    id: uuid.UUID
    role: str
    content: str
    overall_score: int | None = None
    feedback: dict | None = None  # parsed from feedback_json
    created_at: datetime

    @classmethod
    def from_model(cls, m) -> "MessageOut":
        feedback = None
        if m.feedback_json:
            try:
                feedback = json.loads(m.feedback_json)
            except (json.JSONDecodeError, TypeError):
                feedback = None
        return cls(
            id=m.id,
            role=m.role,
            content=m.content,
            overall_score=m.overall_score,
            feedback=feedback,
            created_at=m.created_at,
        )


class InterviewListItem(BaseModel):
    id: uuid.UUID
    title: str
    interview_type: str
    difficulty: str
    role: str | None
    status: str
    overall_score: int | None
    created_at: datetime
    completed_at: datetime | None

    model_config = {"from_attributes": True}


class InterviewDetail(InterviewListItem):
    summary: str | None = None
    messages: list[MessageOut] = []


class TurnResponse(BaseModel):
    """Result of submitting an answer: feedback on it + the next question."""
    answer: MessageOut       # the user's answer, now carrying its score
    question: MessageOut      # the interviewer's next message
    interview_status: str


class SessionReport(BaseModel):
    """Result of ending an interview."""
    interview_id: uuid.UUID
    overall_score: int | None
    summary: str | None
    report: dict | None = None  # full structured report (strengths/weaknesses/…)
