"""
Interview API router.

- /api/chat ............. stateless Gemini proxy (kept for backward compat)
- /api/interviews ....... persistent interview sessions (create/list/get/delete)
- /api/interviews/{id}/messages ... submit an answer -> scored + next question
- /api/interviews/{id}/end ........ finish -> structured session report

All endpoints require a valid Bearer token.
"""

import asyncio
import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth.dependencies import get_current_user
from app.database import get_db
from app.interview import coderunner, gemini, prompts, scoring
from app.interview.schemas import (
    DIFFICULTIES,
    INTERVIEW_TYPES,
    AnswerRequest,
    InterviewCreate,
    InterviewDetail,
    InterviewListItem,
    MessageOut,
    RunCodeRequest,
    SessionReport,
    TurnResponse,
)
from app.models import Interview, Message, User

router = APIRouter(tags=["Interview"])


# ── Helpers ──────────────────────────────────────────────────────────────

def _history_for_gemini(messages: list[Message]) -> list[dict]:
    """Map stored messages to Gemini's user/assistant conversation form."""
    return [
        {"role": m.role, "content": m.content}
        for m in messages
        if m.role in ("user", "assistant")
    ]


def _last_question(messages: list[Message]) -> str:
    """The most recent interviewer (assistant) message — what an answer replies to."""
    for m in reversed(messages):
        if m.role == "assistant":
            return m.content
    return ""


async def _load_owned_interview(
    interview_id, user: User, db: AsyncSession, *, with_messages: bool = True
) -> Interview:
    """Fetch an interview that belongs to `user`, or raise 404."""
    stmt = select(Interview).where(
        Interview.id == interview_id, Interview.user_id == user.id
    )
    if with_messages:
        stmt = stmt.options(selectinload(Interview.messages))
    result = await db.execute(stmt)
    interview = result.scalar_one_or_none()
    if interview is None:
        raise HTTPException(status_code=404, detail="Interview not found.")
    return interview


def _auto_title(data: InterviewCreate) -> str:
    label = data.interview_type.replace("-", " ").title()
    if data.role:
        return f"{label} · {data.role}"[:200]
    return f"{label} interview"[:200]


# ── Stateless proxy (backward compatible) ────────────────────────────────

@router.post(
    "/api/chat",
    summary="Stateless: send an interview turn to the AI and get the response",
)
async def chat(request: Request, _user: User = Depends(get_current_user)):
    """Forward one turn to Gemini and return just the text reply (no persistence)."""
    body = await request.json()
    try:
        text = await gemini.generate(
            body.get("messages", []),
            system=body.get("system", ""),
            max_tokens=int(body.get("maxTokens", 1000)),
        )
    except gemini.GeminiError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail)
    return JSONResponse({"text": text})


# ── Code execution (coding rounds) ───────────────────────────────────────

@router.get("/api/code/languages", summary="List languages available for coding rounds")
async def code_languages(_user: User = Depends(get_current_user)):
    return coderunner.list_languages()


@router.post("/api/code/run", summary="Run code locally (Python / JavaScript)")
async def run_code(body: RunCodeRequest, _user: User = Depends(get_current_user)):
    try:
        return await coderunner.execute(body.language, body.code, body.stdin)
    except coderunner.CodeRunError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail)


# ── Session lifecycle ────────────────────────────────────────────────────

@router.post(
    "/api/interviews",
    response_model=InterviewDetail,
    status_code=201,
    summary="Start a new interview session (AI asks the first question)",
)
async def create_interview(
    data: InterviewCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if data.interview_type not in INTERVIEW_TYPES:
        raise HTTPException(400, f"interview_type must be one of {sorted(INTERVIEW_TYPES)}")
    if data.difficulty not in DIFFICULTIES:
        raise HTTPException(400, f"difficulty must be one of {sorted(DIFFICULTIES)}")

    interview = Interview(
        user_id=user.id,
        title=data.title or _auto_title(data),
        interview_type=data.interview_type,
        difficulty=data.difficulty,
        role=data.role,
        status="active",
    )
    db.add(interview)
    await db.flush()  # assign interview.id

    # Ask Gemini for the opening question.
    system = prompts.build_interviewer_system_prompt(
        data.interview_type, data.difficulty, data.role
    )
    try:
        opening = await gemini.generate(
            [{"role": "user", "content": "Please begin the interview."}],
            system=system,
            max_tokens=1024,
        )
    except gemini.GeminiError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail)

    first_q = Message(interview_id=interview.id, role="assistant", content=opening)
    db.add(first_q)
    await db.commit()

    interview = await _load_owned_interview(interview.id, user, db)
    detail = InterviewListItem.model_validate(interview).model_dump()
    return InterviewDetail(
        **detail,
        summary=interview.summary,
        messages=[MessageOut.from_model(m) for m in interview.messages],
    )


@router.get(
    "/api/interviews",
    response_model=list[InterviewListItem],
    summary="List the current user's interview sessions (newest first)",
)
async def list_interviews(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Interview)
        .where(Interview.user_id == user.id)
        .order_by(Interview.created_at.desc())
    )
    return list(result.scalars().all())


@router.get(
    "/api/interviews/{interview_id}",
    response_model=InterviewDetail,
    summary="Get one session with its full transcript",
)
async def get_interview(
    interview_id,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    interview = await _load_owned_interview(interview_id, user, db)
    detail = InterviewListItem.model_validate(interview).model_dump()
    return InterviewDetail(
        **detail,
        summary=interview.summary,
        messages=[MessageOut.from_model(m) for m in interview.messages],
    )


@router.post(
    "/api/interviews/{interview_id}/messages",
    response_model=TurnResponse,
    summary="Submit an answer: it gets scored and the AI asks the next question",
)
async def post_answer(
    interview_id,
    body: AnswerRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    interview = await _load_owned_interview(interview_id, user, db)
    if interview.status != "active":
        raise HTTPException(400, "This interview has already ended.")

    prior = list(interview.messages)
    question = _last_question(prior)

    # Persist the candidate's answer first.
    answer = Message(interview_id=interview.id, role="user", content=body.content)
    db.add(answer)
    await db.flush()

    # Score the answer AND generate the next question concurrently.
    history = _history_for_gemini(prior) + [{"role": "user", "content": body.content}]
    system = prompts.build_interviewer_system_prompt(
        interview.interview_type, interview.difficulty, interview.role
    )
    is_coding = interview.interview_type == "coding"
    score_res, next_res = await asyncio.gather(
        scoring.score_answer(question, body.content, coding=is_coding) if question else _noop(),
        _safe_generate(history, system),
        return_exceptions=True,
    )

    # Attach the score to the answer (best-effort — never blocks the turn).
    if isinstance(score_res, dict):
        answer.overall_score = _clamp_int(score_res.get("overall"))
        answer.feedback_json = json.dumps(score_res)

    # The next question is required; surface a real failure.
    if isinstance(next_res, gemini.GeminiError):
        await db.rollback()
        raise HTTPException(status_code=next_res.status_code, detail=next_res.detail)
    if isinstance(next_res, Exception):
        await db.rollback()
        raise HTTPException(502, f"Failed to generate next question: {next_res}")

    next_q = Message(interview_id=interview.id, role="assistant", content=next_res)
    db.add(next_q)
    await db.commit()
    await db.refresh(answer)
    await db.refresh(next_q)

    return TurnResponse(
        answer=MessageOut.from_model(answer),
        question=MessageOut.from_model(next_q),
        interview_status=interview.status,
    )


@router.post(
    "/api/interviews/{interview_id}/end",
    response_model=SessionReport,
    summary="Finish the interview and generate a structured performance report",
)
async def end_interview(
    interview_id,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    interview = await _load_owned_interview(interview_id, user, db)
    if interview.status == "completed" and interview.summary:
        # Idempotent: return the existing report.
        return SessionReport(
            interview_id=interview.id,
            overall_score=interview.overall_score,
            summary=interview.summary,
            report=_safe_json(interview.report_json),
        )

    transcript = "\n\n".join(
        f"{'INTERVIEWER' if m.role == 'assistant' else 'CANDIDATE'}: {m.content}"
        for m in interview.messages
        if m.role in ("user", "assistant")
    )
    report = await scoring.summarize_session(transcript) if transcript else None

    interview.status = "completed"
    interview.completed_at = datetime.now(timezone.utc)
    if report:
        interview.overall_score = _clamp_int(report.get("overall"))
        interview.summary = report.get("summary")
        interview.report_json = json.dumps(report)
    await db.commit()

    return SessionReport(
        interview_id=interview.id,
        overall_score=interview.overall_score,
        summary=interview.summary,
        report=report,
    )


@router.delete(
    "/api/interviews/{interview_id}",
    status_code=204,
    summary="Delete a session and its transcript",
)
async def delete_interview(
    interview_id,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    interview = await _load_owned_interview(interview_id, user, db, with_messages=False)
    await db.delete(interview)
    await db.commit()
    return JSONResponse(status_code=204, content=None)


# ── small internals ──────────────────────────────────────────────────────

async def _noop():
    return None


async def _safe_generate(history: list[dict], system: str):
    """Generate the next question; return text or raise GeminiError."""
    return await gemini.generate(history, system=system, max_tokens=1024)


def _clamp_int(v, lo: int = 0, hi: int = 100) -> int | None:
    try:
        return max(lo, min(hi, int(v)))
    except (TypeError, ValueError):
        return None


def _safe_json(raw):
    if not raw:
        return None
    try:
        return json.loads(raw)
    except (json.JSONDecodeError, TypeError):
        return None
