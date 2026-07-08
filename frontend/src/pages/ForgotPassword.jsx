import { useState } from 'react'
import { Link } from 'react-router-dom'
import api, { apiError } from '../api'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (ev) => {
    ev.preventDefault()
    setErr('')
    if (!EMAIL_RE.test(email)) {
      setErr('Enter a valid email address.')
      return
    }
    setBusy(true)
    try {
      await api.post('/api/auth/forgot-password', { email: email.trim() })
      setDone(true)
    } catch (e) {
      setErr(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="card">
        <div className="brand"><span className="orb" /> IRA</div>
        <h1>Reset your password</h1>
        <p className="sub">We'll email you a link to set a new password.</p>

        {done ? (
          <>
            <div className="alert ok">
              If that email is registered, a reset link is on its way. Check your inbox
              (or the server console in dev mode).
            </div>
            <div className="links"><Link to="/login">Back to sign in</Link></div>
          </>
        ) : (
          <>
            {err && <div className="alert error">{err}</div>}
            <form onSubmit={submit} noValidate>
              <div className="field">
                <label>Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                />
              </div>
              <button className="btn" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button>
            </form>
            <div className="links"><Link to="/login">Back to sign in</Link></div>
          </>
        )}
      </div>
    </div>
  )
}
