"""
Email delivery for verification and password-reset links.

If SMTP is configured (SMTP_HOST set in .env), mail is sent over SMTP.
Otherwise the app runs in DEV MODE and prints the links to the server console,
so the verification / reset flows work end-to-end with no email provider.
"""

import asyncio
import smtplib
from email.message import EmailMessage

from app.config import settings


def _send_sync(to: str, subject: str, html: str) -> None:
    """Blocking SMTP send (run in a thread so it doesn't block the event loop)."""
    msg = EmailMessage()
    msg["From"] = settings.SMTP_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content("This message requires an HTML-capable email client.")
    msg.add_alternative(html, subtype="html")

    with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=20) as smtp:
        if settings.SMTP_STARTTLS:
            smtp.starttls()
        if settings.SMTP_USER:
            smtp.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
        smtp.send_message(msg)


async def _send(to: str, subject: str, html: str, dev_line: str) -> None:
    if not settings.email_enabled:
        # DEV MODE — no SMTP configured. Print the link so the flow still works.
        print("\n" + "=" * 72)
        print(f"[DEV EMAIL]  to: {to}")
        print(f"[DEV EMAIL]  subject: {subject}")
        print(f"[DEV EMAIL]  {dev_line}")
        print("=" * 72 + "\n", flush=True)
        return
    try:
        await asyncio.to_thread(_send_sync, to, subject, html)
    except Exception as exc:  # don't let a mail failure break the request
        print(f"[EMAIL ERROR] could not send to {to}: {exc}", flush=True)


async def send_verification_email(to: str, token: str) -> None:
    link = f"{settings.FRONTEND_URL}/verify-email?token={token}"
    html = f"""
    <p>Welcome to IRA 👋</p>
    <p>Confirm your email to finish setting up your account:</p>
    <p><a href="{link}">Verify my email</a></p>
    <p>Or paste this link into your browser:<br>{link}</p>
    <p style="color:#888">This link expires in 24 hours.</p>
    """
    await _send(to, "Verify your IRA account", html, f"Verify link: {link}")


async def send_password_reset_email(to: str, token: str) -> None:
    link = f"{settings.FRONTEND_URL}/reset-password?token={token}"
    html = f"""
    <p>We received a request to reset your IRA password.</p>
    <p><a href="{link}">Reset my password</a></p>
    <p>Or paste this link into your browser:<br>{link}</p>
    <p style="color:#888">This link expires in 1 hour. If you didn't request it, ignore this email.</p>
    """
    await _send(to, "Reset your IRA password", html, f"Reset link: {link}")
