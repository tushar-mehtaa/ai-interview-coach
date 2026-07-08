import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api, { apiError } from '../api'
import { useAuth } from '../auth'
import { listInterviews } from '../interviews'
import { scoreColor } from '../components/Feedback'
import TopBar from '../components/TopBar'

export default function Dashboard() {
  const { user } = useAuth()
  const nav = useNavigate()
  const [sessions, setSessions] = useState([])
  const [notice, setNotice] = useState('')

  useEffect(() => {
    listInterviews().then(setSessions).catch(() => setSessions([]))
  }, [])

  const stats = useMemo(() => {
    const completed = sessions.filter((s) => s.overall_score != null)
    const scores = completed.map((s) => s.overall_score)
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null
    const best = scores.length ? Math.max(...scores) : null
    return { total: sessions.length, completed: completed.length, avg, best }
  }, [sessions])

  const resend = async () => {
    setNotice('')
    try {
      await api.post('/api/auth/resend-verification', { email: user.email })
      setNotice('Verification email sent — check your inbox (or the server console in dev mode).')
    } catch (e) {
      setNotice(apiError(e))
    }
  }

  const recent = sessions.slice(0, 4)

  return (
    <>
      <TopBar />
      <div className="page">
        <div className="page-head">
          <h1>Hi, {user.full_name || user.email.split('@')[0]}</h1>
          <p className="muted">Ready to practice? Start a mock interview and get scored, actionable feedback.</p>
        </div>

        {!user.is_verified && (
          <div className="alert warn">
            Your email isn’t verified yet.{' '}
            <button className="inline-link" onClick={resend}>Resend verification email</button>
          </div>
        )}
        {notice && <div className="alert ok">{notice}</div>}

        <div className="stat-grid">
          <div className="stat"><div className="stat-num">{stats.total}</div><div className="stat-label">Interviews</div></div>
          <div className="stat"><div className="stat-num">{stats.completed}</div><div className="stat-label">Completed</div></div>
          <div className="stat">
            <div className="stat-num" style={{ color: scoreColor(stats.avg) }}>{stats.avg ?? '—'}</div>
            <div className="stat-label">Avg score</div>
          </div>
          <div className="stat">
            <div className="stat-num" style={{ color: scoreColor(stats.best) }}>{stats.best ?? '—'}</div>
            <div className="stat-label">Best score</div>
          </div>
        </div>

        <div className="cta-panel">
          <div>
            <h3>Start a new interview</h3>
            <p className="muted">Behavioral, technical, system design, or role-specific — your choice.</p>
          </div>
          <button className="btn" onClick={() => nav('/interview/new')}>New interview →</button>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h3>Recent sessions</h3>
            <Link to="/history" className="inline-link">View all</Link>
          </div>
          {recent.length === 0 ? (
            <p className="muted">No sessions yet — your practice history will appear here.</p>
          ) : (
            <div className="session-list">
              {recent.map((it) => (
                <Link key={it.id} to={`/interview/${it.id}`} className="session-row">
                  <div className="session-score" style={{ color: scoreColor(it.overall_score), borderColor: scoreColor(it.overall_score) }}>
                    {it.overall_score ?? '—'}
                  </div>
                  <div className="session-main">
                    <div className="session-title">{it.title}</div>
                    <div className="session-meta">
                      <span className="chip">{it.interview_type}</span>
                      <span className={`chip ${it.status === 'completed' ? 'chip-done' : 'chip-live'}`}>{it.status}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
