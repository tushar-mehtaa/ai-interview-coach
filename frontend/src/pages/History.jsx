import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiError } from '../api'
import { deleteInterview, listInterviews } from '../interviews'
import { scoreColor } from '../components/Feedback'
import TopBar from '../components/TopBar'

function fmtDate(iso) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    })
  } catch {
    return ''
  }
}

export default function History() {
  const nav = useNavigate()
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')

  const load = () => {
    listInterviews()
      .then(setItems)
      .catch((e) => setError(apiError(e, 'Could not load your history.')))
  }
  useEffect(load, [])

  const remove = async (e, id) => {
    e.preventDefault()
    e.stopPropagation()
    if (!confirm('Delete this interview and its transcript?')) return
    try {
      await deleteInterview(id)
      setItems((xs) => xs.filter((x) => x.id !== id))
    } catch (err) {
      setError(apiError(err, 'Could not delete.'))
    }
  }

  return (
    <>
      <TopBar />
      <div className="page">
        <div className="page-head row">
          <div>
            <h1>Interview history</h1>
            <p className="muted">Revisit any session and its feedback.</p>
          </div>
          <button className="btn" onClick={() => nav('/interview/new')}>New interview</button>
        </div>

        {error && <div className="alert error">{error}</div>}

        {items === null ? (
          <div className="muted">Loading…</div>
        ) : items.length === 0 ? (
          <div className="panel empty">
            <p>No interviews yet.</p>
            <button className="btn" onClick={() => nav('/interview/new')}>Start your first →</button>
          </div>
        ) : (
          <div className="session-list">
            {items.map((it) => (
              <Link key={it.id} to={`/interview/${it.id}`} className="session-row">
                <div
                  className="session-score"
                  style={{ color: scoreColor(it.overall_score), borderColor: scoreColor(it.overall_score) }}
                >
                  {it.overall_score ?? '—'}
                </div>
                <div className="session-main">
                  <div className="session-title">{it.title}</div>
                  <div className="session-meta">
                    <span className="chip">{it.interview_type}</span>
                    <span className="chip">{it.difficulty}</span>
                    <span className={`chip ${it.status === 'completed' ? 'chip-done' : 'chip-live'}`}>
                      {it.status}
                    </span>
                    <span className="muted">{fmtDate(it.created_at)}</span>
                  </div>
                </div>
                <button className="icon-btn" title="Delete" onClick={(e) => remove(e, it.id)}>✕</button>
              </Link>
            ))}
          </div>
        )}
      </div>
    </>
  )
}
