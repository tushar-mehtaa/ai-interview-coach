"""
Prompt builders for the interview engine.

Kept separate from the router so the interviewer persona and the scoring rubric
can evolve independently (and be unit-tested) as new tracks/difficulties land.
"""

# Human-readable guidance per track. Extend freely for new tracks.
_TRACK_GUIDANCE = {
    "behavioral": (
        "Focus on past experience, teamwork, conflict, leadership, and failure. "
        "Expect answers in STAR form (Situation, Task, Action, Result) and probe "
        "for specifics when the candidate is vague."
    ),
    "technical": (
        "Ask focused technical questions for the candidate's field (data "
        "structures, algorithms, language/runtime internals, debugging). Ask them "
        "to reason out loud and justify trade-offs."
    ),
    "system-design": (
        "Pose an open-ended design problem (e.g. design a URL shortener, a news "
        "feed, a rate limiter). Push on scalability, data modelling, bottlenecks, "
        "and trade-offs. Ask them to state assumptions."
    ),
    "role-specific": (
        "Tailor every question tightly to the target role and seniority, mixing "
        "behavioral and domain questions a real hiring manager for that role "
        "would ask."
    ),
    "coding": (
        "Pose ONE concrete coding problem at a time, with a clear prompt, at "
        "least one input/output example, and constraints. The candidate will "
        "write and RUN code in an editor, then submit it. After a submission, "
        "discuss correctness, time/space complexity, and edge cases, then either "
        "probe deeper or pose the next problem. Keep each problem self-contained."
    ),
}

_DIFFICULTY_GUIDANCE = {
    "easy": "Keep questions approachable and offer gentle hints if they stall.",
    "medium": "Use standard interview difficulty; expect solid, structured answers.",
    "hard": (
        "Ask demanding, senior-level questions with layered follow-ups; do not "
        "accept surface-level answers."
    ),
}


def build_interviewer_system_prompt(
    interview_type: str,
    difficulty: str,
    role: str | None,
) -> str:
    """System instruction that makes Gemini behave like a real interviewer."""
    track = _TRACK_GUIDANCE.get(interview_type, _TRACK_GUIDANCE["behavioral"])
    diff = _DIFFICULTY_GUIDANCE.get(difficulty, _DIFFICULTY_GUIDANCE["medium"])
    role_line = (
        f"The candidate is interviewing for: {role}.\n"
        if role
        else "No specific role was given; keep questions broadly applicable.\n"
    )

    return (
        "You are IRA, an expert interview coach conducting a realistic mock "
        f"interview. This is a {difficulty} {interview_type} interview.\n\n"
        f"{role_line}\n"
        f"Track guidance: {track}\n"
        f"Difficulty guidance: {diff}\n\n"
        "Rules:\n"
        "- Ask ONE question at a time and then wait for the answer.\n"
        "- Open with a brief, warm greeting and your first question.\n"
        "- When an answer is shallow or vague, ask a targeted follow-up instead "
        "of moving on.\n"
        "- Stay in character as the interviewer. Do NOT grade or lecture "
        "mid-interview; a separate scoring pass handles feedback.\n"
        "- Keep your turns concise (usually 1-3 sentences plus the question)."
    )


# ── Scoring (Phase 2) ─────────────────────────────────────────────────────

# The rubric dimensions we ask Gemini to score, 0-10 each.
SCORE_DIMENSIONS = ["star", "clarity", "specificity", "conciseness"]


def build_answer_scoring_prompt(question: str, answer: str) -> tuple[str, str]:
    """Return (system, user) prompts that make Gemini grade one answer as JSON."""
    system = (
        "You are a strict but fair interview evaluator. Grade the candidate's "
        "answer to the interviewer's question. Respond with ONLY a JSON object, "
        "no prose, matching exactly this shape:\n"
        "{\n"
        '  "overall": <int 0-100>,\n'
        '  "star": <int 0-10>,\n'
        '  "clarity": <int 0-10>,\n'
        '  "specificity": <int 0-10>,\n'
        '  "conciseness": <int 0-10>,\n'
        '  "strengths": [<short string>, ...],\n'
        '  "improvements": [<short string>, ...],\n'
        '  "filler_words": <int count of filler words like um/uh/like/you know>,\n'
        '  "suggestion": <one concrete rewritten-answer tip, 1-2 sentences>\n'
        "}\n"
        "STAR measures Situation/Task/Action/Result structure (use 0 if the "
        "question is purely technical and STAR does not apply). Be concise."
    )
    user = (
        f"INTERVIEWER QUESTION:\n{question}\n\n"
        f"CANDIDATE ANSWER:\n{answer}\n\n"
        "Grade this answer now as JSON."
    )
    return system, user


def build_code_scoring_prompt(question: str, answer: str) -> tuple[str, str]:
    """Return (system, user) prompts that grade a code submission as JSON."""
    system = (
        "You are a senior engineer grading a candidate's code submission to a "
        "coding-interview problem. The submission may include the code and its "
        "execution output. Respond with ONLY a JSON object of exactly this shape:\n"
        "{\n"
        '  "overall": <int 0-100>,\n'
        '  "correctness": <int 0-10>,\n'
        '  "efficiency": <int 0-10>,\n'
        '  "readability": <int 0-10>,\n'
        '  "edge_cases": <int 0-10>,\n'
        '  "strengths": [<short string>, ...],\n'
        '  "improvements": [<short string>, ...],\n'
        '  "suggestion": <one concrete improvement tip, 1-2 sentences>\n'
        "}\n"
        "Judge correctness against the problem, efficiency by time/space "
        "complexity, readability by naming/structure, and edge_cases by handling "
        "of empty/large/boundary inputs. Be concise."
    )
    user = (
        f"PROBLEM:\n{question}\n\n"
        f"CANDIDATE SUBMISSION:\n{answer}\n\n"
        "Grade this submission now as JSON."
    )
    return system, user


def build_session_summary_prompt(transcript: str) -> tuple[str, str]:
    """Return (system, user) prompts for an end-of-session summary as JSON."""
    system = (
        "You are an interview coach writing a final report for a completed mock "
        "interview. Respond with ONLY a JSON object of this shape:\n"
        "{\n"
        '  "overall": <int 0-100>,\n'
        '  "summary": <2-4 sentence overall assessment>,\n'
        '  "strengths": [<short string>, ...],\n'
        '  "weaknesses": [<short string>, ...],\n'
        '  "focus_next": [<short actionable string>, ...]\n'
        "}"
    )
    user = f"FULL INTERVIEW TRANSCRIPT:\n{transcript}\n\nWrite the report now as JSON."
    return system, user
