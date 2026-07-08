import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiError } from '../api'
import {
  DIFFICULTIES,
  INTERVIEW_TYPES,
  createInterview,
} from '../interviews'
import TopBar from '../components/TopBar'

export default function NewInterview() {
  const nav = useNavigate()
  const [type, setType] = useState('behavioral')
  const [difficulty, setDifficulty] = useState('medium')
  const [role, setRole] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const start = async () => {
    setBusy(true)
    setError('')
    try {
      const iv = await createInterview({
        interview_type: type,
        difficulty,
        role: role.trim() || null,
      })
      nav(`/interview/${iv.id}`)
    } catch (e) {
      setError(apiError(e, 'Could not start the interview.'))
      setBusy(false)
    }
  }

  return (
    <>
      <TopBar />
      <div className="page">
        <div className="page-head">
          <h1>New interview</h1>
          <p className="muted">Pick a track and difficulty. IRA will tailor the questions.</p>
        </div>

        {error && <div className="alert error">{error}</div>}

        <div className="panel">
          <h3>Track</h3>
          <div className="choice-grid">
            {INTERVIEW_TYPES.map((t) => (
              <button
                key={t.value}
                className={`choice ${type === t.value ? 'active' : ''}`}
                onClick={() => setType(t.value)}
                type="button"
              >
                <span className="choice-label">{t.label}</span>
                <span className="choice-blurb">{t.blurb}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <h3>Difficulty</h3>
          <div className="seg">
            {DIFFICULTIES.map((d) => (
              <button
                key={d.value}
                type="button"
                className={`seg-btn ${difficulty === d.value ? 'active' : ''}`}
                onClick={() => setDifficulty(d.value)}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <h3>Target role <span className="muted">(optional)</span></h3>
          <input
            className="text-input"
            placeholder="e.g. Senior Backend Engineer at a fintech"
            value={role}
            onChange={(e) => setRole(e.target.value)}
          />
        </div>

        <div className="actions">
          <button className="btn" onClick={start} disabled={busy}>
            {busy ? 'Starting…' : 'Start interview →'}
          </button>
          <button className="btn btn-ghost" onClick={() => nav('/')} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </>
  )
}
