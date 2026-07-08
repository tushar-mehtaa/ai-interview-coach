import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { apiError } from '../api'

export default function VerifyEmail() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [status, setStatus] = useState('verifying') // 'verifying' | 'ok' | 'error'
  const [message, setMessage] = useState('')
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current) return // guard against React 18 StrictMode double-invoke
    ran.current = true

    if (!token) {
      setStatus('error')
      setMessage('This verification link is missing its token.')
      return
    }
    api
      .post('/api/auth/verify-email', { token })
      .then((r) => {
        setStatus('ok')
        setMessage(r.data.message || 'Email verified.')
      })
      .catch((e) => {
        setStatus('error')
        setMessage(apiError(e, 'Verification failed or the link expired.'))
      })
  }, [token])

  return (
    <div className="auth-wrap">
      <div className="card">
        <div className="brand"><span className="orb" /> IRA</div>
        <h1>Email verification</h1>
        {status === 'verifying' && <div className="alert warn">Verifying your email…</div>}
        {status === 'ok' && <div className="alert ok">{message}</div>}
        {status === 'error' && <div className="alert error">{message}</div>}
        <div className="links">
          <Link to="/">Go to dashboard</Link> · <Link to="/login">Sign in</Link>
        </div>
      </div>
    </div>
  )
}
