import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiError } from '../api'
import { useAuth } from '../auth'
import GoogleButton from '../components/GoogleButton'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Login() {
  const { login, googleLogin } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const validate = () => {
    const e = {}
    if (!EMAIL_RE.test(email)) e.email = 'Enter a valid email address.'
    if (!password) e.password = 'Enter your password.'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = async (ev) => {
    ev.preventDefault()
    setFormError('')
    if (!validate()) return
    setBusy(true)
    try {
      await login(email.trim(), password, remember)
      navigate('/')
    } catch (err) {
      setFormError(apiError(err, 'Could not sign in.'))
    } finally {
      setBusy(false)
    }
  }

  const onGoogle = async (credential) => {
    setFormError('')
    setBusy(true)
    try {
      await googleLogin(credential, remember)
      navigate('/')
    } catch (err) {
      setFormError(apiError(err, 'Google sign-in failed.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="card">
        <div className="brand"><span className="orb" /> IRA</div>
        <h1>Welcome back</h1>
        <p className="sub">Sign in to start your mock interview.</p>

        {formError && <div className="alert error">{formError}</div>}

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
            {errors.email && <div className="err">{errors.email}</div>}
          </div>
          <div className="field">
            <label>Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              autoComplete="current-password"
            />
            {errors.password && <div className="err">{errors.password}</div>}
          </div>
          <div className="row-between">
            <label className="checkbox">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              Remember me
            </label>
            <Link to="/forgot-password" className="inline-link">Forgot password?</Link>
          </div>
          <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        </form>

        <div className="divider">or</div>
        <GoogleButton onCredential={onGoogle} />

        <div className="links">No account? <Link to="/signup">Create one</Link></div>
      </div>
    </div>
  )
}
