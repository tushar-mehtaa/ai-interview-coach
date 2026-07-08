import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { apiError } from '../api'
import PasswordStrengthMeter, { meetsPolicy } from '../components/PasswordStrengthMeter'

export default function ResetPassword() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (ev) => {
    ev.preventDefault()
    setErr('')
    if (!meetsPolicy(password)) {
      setErr('Password needs 8+ characters with an uppercase, lowercase, and a number.')
      return
    }
    if (password !== confirm) {
      setErr('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      await api.post('/api/auth/reset-password', { token, new_password: password })
      setDone(true)
    } catch (e) {
      setErr(apiError(e))
    } finally {
      setBusy(false)
    }
  }

  if (!token) {
    return (
      <div className="auth-wrap">
        <div className="card">
          <div className="brand"><span className="orb" /> IRA</div>
          <h1>Invalid link</h1>
          <div className="alert error">This reset link is missing its token. Request a new one.</div>
          <div className="links"><Link to="/forgot-password">Request a reset link</Link></div>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-wrap">
      <div className="card">
        <div className="brand"><span className="orb" /> IRA</div>
        <h1>Set a new password</h1>

        {done ? (
          <>
            <div className="alert ok">Password updated. You can now sign in.</div>
            <div className="links"><Link to="/login">Go to sign in</Link></div>
          </>
        ) : (
          <>
            {err && <div className="alert error">{err}</div>}
            <form onSubmit={submit} noValidate>
              <div className="field">
                <label>New password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                />
                <PasswordStrengthMeter value={password} />
              </div>
              <div className="field">
                <label>Confirm password</label>
                <input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                />
              </div>
              <button className="btn" disabled={busy}>{busy ? 'Updating…' : 'Update password'}</button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}
