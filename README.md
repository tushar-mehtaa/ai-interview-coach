# IRA — AI Interview Coach (with Authentication)

A FastAPI + PostgreSQL backend with JWT auth and a Gemini-powered mock-interview
proxy, fronted by a React auth app that gates access to the IRA interview page.

```
React auth app  (Vite, :5173)            FastAPI backend (:8000)
  ├─ Sign up / Login / Google              ├─ /api/auth/*  (JWT, bcrypt, Google, email)
  ├─ Forgot / Verify / Reset               ├─ /api/chat    (Gemini proxy, auth-protected)
  ├─ Protected dashboard                   └─ /            (serves the IRA interview page)
  └─ "Open IRA Interview" ───hands off JWT──▶  public/index.html (interview UI)
                                                     │
                                            PostgreSQL (users table)
```

## Features
Sign up · Login · Google Sign-In · Forgot password · Email verification ·
Reset password · Protected routes · Logout · Remember me · Form validation ·
Password-strength meter.

---

## Prerequisites
- **Python 3.11+** (3.13 tested)
- **Node.js 18+** (22 tested) — for the React app
- **SQL Server** running locally (default instance `MSSQLSERVER`, tested) with the
  **ODBC Driver 18 for SQL Server**. (PostgreSQL also works — just change `DATABASE_URL`.)

---

## 1. Backend setup

```powershell
# from the project root
python -m pip install -r requirements.txt
```

### Configure `.env` (project root)
Copy `.env.example` to `.env` and fill it in.

```env
GEMINI_API_KEY=your-gemini-key
# SQL Server, local default instance, Windows authentication:
DATABASE_URL=mssql+aioodbc://@localhost/ira_coach?driver=ODBC+Driver+18+for+SQL+Server&Trusted_Connection=yes&TrustServerCertificate=yes
JWT_SECRET_KEY=generate-a-long-random-string
```
- Uses **Windows authentication** (the usual local SSMS setup) — no DB password needed.
- For a **named instance** (e.g. SQL Express) use `@localhost%5CSQLEXPRESS` (the
  `%5C` is an escaped backslash).
- To use **PostgreSQL** instead:
  `postgresql+asyncpg://postgres:YOUR_PASSWORD@localhost:5432/ira_coach`.

Generate a strong secret:
```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Optional keys (safe to leave blank): `GOOGLE_CLIENT_ID`, `SMTP_*`,
`FRONTEND_URL` (defaults to `http://localhost:5173`).

### Create the database
The **tables** are created automatically on startup, but the **database** must
exist first. In SSMS (or any SQL client) connected to your instance, run:
```sql
IF DB_ID('ira_coach') IS NULL CREATE DATABASE ira_coach;
```

### Run the backend
```powershell
python -m uvicorn app.main:app --reload --port 8000
```
- API docs: http://localhost:8000/docs
- IRA interview page: http://localhost:8000/ (you'll be sent to login if not signed in)

---

## 2. Frontend setup (React)

```powershell
cd frontend
npm install
copy .env.example .env   # then edit if needed
npm run dev
```
Open **http://localhost:5173** → sign up → you land on the dashboard →
**Open IRA Interview**.

`frontend/.env`:
```env
VITE_API_URL=http://localhost:8000
VITE_IRA_URL=http://localhost:8000/
VITE_GOOGLE_CLIENT_ID=        # optional; must match backend GOOGLE_CLIENT_ID
```

---

## 3. Email verification & password reset (dev mode)
With no SMTP configured, the backend prints the verification / reset **links to
its console** instead of emailing them. Look for a boxed `[DEV EMAIL]` block in
the uvicorn terminal, copy the link, and open it.

To send real emails, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD`, `SMTP_FROM` in `.env` (e.g. a Gmail account + app password).

---

## 4. Google Sign-In (optional)
1. Google Cloud Console → **APIs & Services → Credentials → Create OAuth client ID → Web**.
2. Add **Authorized JavaScript origin**: `http://localhost:5173`.
3. Copy the **Client ID** into both:
   - backend `.env`: `GOOGLE_CLIENT_ID=...`
   - frontend `.env`: `VITE_GOOGLE_CLIENT_ID=...`
4. Restart both servers. The Google button appears automatically.

---

## API reference (`/api/auth`)
| Method | Path | Purpose |
|---|---|---|
| POST | `/register` | Create account (emails a verification link) |
| POST | `/login` | Email + password → tokens (`remember_me` supported) |
| POST | `/google` | Sign in / up with a Google ID token |
| POST | `/refresh` | Refresh token → new access token |
| GET  | `/me` | Current user (requires Bearer token) |
| POST | `/logout` | Client discards tokens |
| POST | `/verify-email` | Confirm email with a token |
| POST | `/resend-verification` | Re-send the verification email |
| POST | `/forgot-password` | Email a reset link |
| POST | `/reset-password` | Set a new password with a token |
| POST | `/api/chat` | Gemini interview proxy (requires Bearer token) |

---

## How auth flows into the interview
1. The React app stores the access + refresh JWTs (localStorage if "Remember me",
   else sessionStorage).
2. "Open IRA Interview" navigates to the backend page, passing the tokens in the
   URL hash (`#at=…&rt=…`).
3. `public/js/auth.js` captures them and attaches `Authorization: Bearer …` to
   every `/api/chat` call, refreshing automatically and bouncing back to the
   React login if the session expires.

---

## Production notes (not done here)
- Serve the built React app (`npm run build` → `frontend/dist`) from FastAPI (or a
  CDN) so everything is same-origin; then store the refresh token in an
  **httpOnly cookie** instead of the URL hash / localStorage.
- Use **Alembic** migrations instead of `create_all`.
- Add rate limiting on `/api/auth/*` and a refresh-token blocklist for true logout.
- Serve over **HTTPS** and set a strong, secret `JWT_SECRET_KEY`.
