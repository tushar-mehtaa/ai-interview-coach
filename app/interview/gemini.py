"""
Reusable Google Gemini client.

Centralises the call to Gemini so every feature (the stateless /api/chat proxy,
session turns, and the scoring engine) shares one retry-hardened code path and
keeps the API key server-side.
"""

import asyncio

import httpx

from app.config import settings

GEMINI_URL = (
    f"https://generativelanguage.googleapis.com/v1beta/models/"
    f"{settings.GEMINI_MODEL}:generateContent"
)

# Gemini's free tier intermittently returns 503 (overloaded) / 429 (rate
# limited) / 500. These are safe to retry with backoff.
_RETRYABLE = {429, 500, 503}


class GeminiError(Exception):
    """Raised when Gemini cannot produce a usable reply."""

    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


def to_gemini_contents(messages: list[dict]) -> list[dict]:
    """Convert 'user'/'assistant' messages to Gemini 'user'/'model' contents."""
    contents = []
    for m in messages:
        role = "model" if m.get("role") == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": m.get("content", "")}]})
    return contents


def _extract_text(data: dict) -> str:
    """Pull reply text out of a Gemini response (robust to empty candidates)."""
    candidates = data.get("candidates") or []
    if not candidates:
        return ""
    parts = (candidates[0].get("content") or {}).get("parts") or []
    return "".join(p.get("text", "") for p in parts).strip()


async def generate(
    messages: list[dict],
    system: str = "",
    max_tokens: int = 1000,
    *,
    force_json: bool = False,
) -> str:
    """Send a conversation to Gemini and return the reply text.

    Args:
        messages: [{"role": "user"|"assistant", "content": str}, ...]
        system:   optional system instruction.
        max_tokens: soft cap (floored to 2048 so long answers/JSON aren't cut).
        force_json: ask Gemini to emit application/json (used by the scorer).

    Raises:
        GeminiError: on missing key, hard errors, exhausted retries, or empty text.
    """
    if not settings.GEMINI_API_KEY:
        raise GeminiError(500, "Server is missing GEMINI_API_KEY. Add it to .env.")

    generation_config: dict = {
        "maxOutputTokens": max(int(max_tokens), 2048),
        # Disable Gemini 2.5 "thinking" so it doesn't burn the whole budget
        # reasoning and return empty text.
        "thinkingConfig": {"thinkingBudget": 0},
    }
    if force_json:
        generation_config["responseMimeType"] = "application/json"

    payload: dict = {
        "contents": to_gemini_contents(messages),
        "generationConfig": generation_config,
    }
    if system:
        payload["systemInstruction"] = {"parts": [{"text": system}]}

    last_detail = "Gemini was unavailable. Please try again."
    async with httpx.AsyncClient(timeout=60) as client:
        for attempt in range(4):
            try:
                resp = await client.post(
                    GEMINI_URL,
                    json=payload,
                    headers={"content-type": "application/json"},
                    params={"key": settings.GEMINI_API_KEY},
                )
            except httpx.RequestError as exc:
                last_detail = f"Could not reach Gemini: {exc}"
            else:
                if resp.status_code == 200:
                    text = _extract_text(resp.json())
                    if not text:
                        raise GeminiError(
                            502,
                            "Gemini returned no text (possibly a safety filter). "
                            "Try rephrasing.",
                        )
                    return text
                last_detail = resp.text
                # A daily free-tier quota (429 "…PerDay…") won't clear on retry —
                # surface a clean, actionable message immediately.
                if resp.status_code == 429 and (
                    "PerDay" in last_detail or "per day" in last_detail.lower()
                ):
                    raise GeminiError(
                        429,
                        "You've reached today's free Gemini limit (about 20 requests/"
                        "day on the free tier). It resets in ~24 hours. To remove the "
                        "cap, enable billing on your Gemini API key at "
                        "aistudio.google.com — the flash model costs a fraction of a "
                        "cent per request.",
                    )
                if resp.status_code not in _RETRYABLE:
                    raise GeminiError(resp.status_code, resp.text)
            if attempt < 3:
                await asyncio.sleep(1.5 * (2**attempt))  # 1.5s, 3s, 6s

    raise GeminiError(
        503,
        "Gemini is busy right now (free-tier overload). Wait a few seconds and "
        f"try again. Last response: {last_detail}",
    )
