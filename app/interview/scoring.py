"""
Answer scoring & session summarisation (Phase 2).

Wraps the Gemini client with the scoring prompts and defensive JSON parsing so a
malformed model response degrades gracefully instead of 500-ing a turn.
"""

import json

from app.interview import gemini, prompts


def _parse_json(raw: str) -> dict | None:
    """Best-effort parse of a JSON object from a model reply."""
    raw = raw.strip()
    # Strip ```json ... ``` fences if the model added them despite instructions.
    if raw.startswith("```"):
        raw = raw.strip("`")
        if raw.lower().startswith("json"):
            raw = raw[4:]
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        # Fall back to the outermost {...} slice.
        start, end = raw.find("{"), raw.rfind("}")
        if start != -1 and end != -1 and end > start:
            try:
                return json.loads(raw[start : end + 1])
            except json.JSONDecodeError:
                return None
    return None


async def score_answer(question: str, answer: str, *, coding: bool = False) -> dict | None:
    """Grade one answer. Returns the rubric dict, or None if scoring failed.

    Uses a code-specific rubric (correctness/efficiency/readability/edge_cases)
    when `coding` is set, otherwise the behavioral rubric (STAR/clarity/…).
    """
    if coding:
        system, user = prompts.build_code_scoring_prompt(question, answer)
    else:
        system, user = prompts.build_answer_scoring_prompt(question, answer)
    try:
        raw = await gemini.generate(
            [{"role": "user", "content": user}],
            system=system,
            max_tokens=2048,
            force_json=True,
        )
    except gemini.GeminiError:
        return None  # scoring is best-effort; never block the interview on it
    data = _parse_json(raw)
    if not isinstance(data, dict) or "overall" not in data:
        return None
    return data


async def summarize_session(transcript: str) -> dict | None:
    """Produce an end-of-session report dict, or None if it failed."""
    system, user = prompts.build_session_summary_prompt(transcript)
    try:
        raw = await gemini.generate(
            [{"role": "user", "content": user}],
            system=system,
            max_tokens=2048,
            force_json=True,
        )
    except gemini.GeminiError:
        return None
    data = _parse_json(raw)
    if not isinstance(data, dict) or "overall" not in data:
        return None
    return data
