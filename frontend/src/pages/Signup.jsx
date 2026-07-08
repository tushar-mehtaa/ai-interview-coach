import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiError } from '../api'
import { useAuth } from '../auth'
import GoogleButton from '../components/GoogleButton'
import PasswordStrengthMeter, { meetsPolicy } from '../components/PasswordStrengthMeter'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Signup() {
  const { signup, googleLogin } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const validate = () => {
    const e = {}
    if (!EMAIL_RE.test(email)) e.email = 'Enter a valid email address.'
    if (!meetsPolicy(password)) {
      e.password = 'Password needs 8+ characters with an uppercase, lowercase, and a number.'
    }
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const submit = async (ev) => {
    ev.preventDefault()
    setFormError('')
    if (!validate()) return
    setBusy(true)
    try {
      await signup({ email: email.trim(), password, full_name: fullName.trim() || null })
      navigate('/')
    } catch (err) {
      setFormError(apiError(err, 'Could not create your account.'))
    } finally {
      setBusy(false)
    }
  }

  const onGoogle = async (credential) => {
    setFormError('')
    setBusy(true)
    try {
      await googleLogin(credential, false)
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
        <h1>Create your account</h1>
        <p className="sub">Practice interviews with an AI coach.</p>

        {formError && <div className="alert error">{formError}</div>}

        <form onSubmit={submit} noValidate>
          <div className="field">
            <label>Full name <span className="muted">(optional)</span></label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Alex Mehta"
              autoComplete="name"
            />
          </div>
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
              placeholder="Create a strong password"
              autoComplete="new-password"
            />
            <PasswordStrengthMeter value={password} />
            {errors.password && <div className="err">{errors.password}</div>}
          </div>
          <button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        </form>

        <div className="divider">or</div>
        <GoogleButton onCredential={onGoogle} />

        <div className="links">Already have an account? <Link to="/login">Sign in</Link></div>
      </div>
    </div>
  )
}
