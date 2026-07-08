"""
Local code runner for coding rounds.

Piston's public sandbox became whitelist-only (2026-02-15) and Docker isn't
available to self-host it, so we execute against locally-installed runtimes
(Python, Node.js). Each run is a short-lived subprocess with a wall-clock
timeout and truncated output.

Security note: this runs the candidate's own code on the host with a timeout —
acceptable for a local single-user practice tool, NOT for untrusted multi-tenant
use. For that, swap this module for a sandbox (self-hosted Piston / Judge0).
"""

import asyncio
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

RUN_TIMEOUT_SEC = 8
MAX_OUTPUT_CHARS = 20_000

# language -> (file extension, command builder)
_LANGS: dict[str, dict] = {
    "python": {"ext": ".py", "which": sys.executable or "python", "args": lambda exe, f: [exe, f]},
    "javascript": {"ext": ".js", "which": "node", "args": lambda exe, f: [exe, f]},
}

_versions: dict[str, str] = {}


class CodeRunError(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail
        super().__init__(detail)


def _resolve_exe(spec: dict) -> str | None:
    """Absolute path to the runtime executable, or None if not installed."""
    which = spec["which"]
    if Path(which).is_file():
        return which
    return shutil.which(which)


def _version_of(exe: str) -> str:
    try:
        out = subprocess.run(
            [exe, "--version"], capture_output=True, text=True, timeout=5
        )
        return (out.stdout or out.stderr).strip().splitlines()[0] if (out.stdout or out.stderr) else ""
    except Exception:
        return ""


def list_languages() -> list[dict]:
    """Languages that are actually runnable on this host."""
    out = []
    for lang, spec in _LANGS.items():
        exe = _resolve_exe(spec)
        if not exe:
            continue
        if lang not in _versions:
            _versions[lang] = _version_of(exe)
        out.append({"language": lang, "version": _versions[lang]})
    return out


def _truncate(s: str) -> str:
    if s and len(s) > MAX_OUTPUT_CHARS:
        return s[:MAX_OUTPUT_CHARS] + "\n…(output truncated)"
    return s


def _run_sync(language: str, code: str, stdin: str) -> dict:
    spec = _LANGS.get(language)
    if not spec:
        raise CodeRunError(400, f"Unsupported language: {language}. Available: {list(_LANGS)}")
    exe = _resolve_exe(spec)
    if not exe:
        raise CodeRunError(
            503,
            f"'{language}' isn't installed on the server. Install its runtime or "
            "use a language that is available.",
        )

    with tempfile.TemporaryDirectory(prefix="ira_run_") as tmp:
        src = Path(tmp) / f"main{spec['ext']}"
        src.write_text(code, encoding="utf-8")
        try:
            proc = subprocess.run(
                spec["args"](exe, str(src)),
                input=stdin,
                capture_output=True,
                text=True,
                timeout=RUN_TIMEOUT_SEC,
                cwd=tmp,
            )
        except subprocess.TimeoutExpired:
            return {
                "language": language, "version": _versions.get(language, ""),
                "stdout": "", "stderr": f"Execution timed out after {RUN_TIMEOUT_SEC}s.",
                "output": "", "code": None, "signal": "SIGKILL", "timed_out": True,
            }

    stdout, stderr = _truncate(proc.stdout), _truncate(proc.stderr)
    return {
        "language": language,
        "version": _versions.get(language, ""),
        "stdout": stdout,
        "stderr": stderr,
        "output": (stdout + stderr),
        "code": proc.returncode,
        "signal": None,
        "timed_out": False,
    }


async def execute(language: str, code: str, stdin: str = "") -> dict:
    """Run code off the event loop (subprocess.run is blocking)."""
    return await asyncio.to_thread(_run_sync, language.lower(), code, stdin)
