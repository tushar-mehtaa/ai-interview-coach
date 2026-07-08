/**
 * Score visualisations shared across the interview + report screens.
 */

function scoreColor(score) {
  if (score == null) return 'var(--muted)'
  if (score >= 75) return 'var(--good)'
  if (score >= 50) return '#c98a10'
  return 'var(--bad)'
}

/** A circular 0-100 score gauge. */
export function ScoreRing({ score, size = 64, label }) {
  const pct = Math.max(0, Math.min(100, score ?? 0))
  const color = scoreColor(score)
  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <div
        className="score-ring-dial"
        style={{ background: `conic-gradient(${color} ${pct * 3.6}deg, #e9ebf0 0deg)` }}
      >
        <div className="score-ring-hole">
          <span style={{ color }}>{score == null ? '—' : score}</span>
        </div>
      </div>
      {label && <div className="score-ring-label">{label}</div>}
    </div>
  )
}

/** Small labelled 0-10 rubric bar. */
function RubricBar({ label, value }) {
  const pct = Math.max(0, Math.min(10, value ?? 0)) * 10
  return (
    <div className="rubric">
      <div className="rubric-top">
        <span>{label}</span>
        <span className="rubric-val">{value ?? '—'}/10</span>
      </div>
      <div className="rubric-bar">
        <div style={{ width: `${pct}%`, background: scoreColor(pct) }} />
      </div>
    </div>
  )
}

// Known rubric dimensions across tracks (behavioral + coding), with labels.
const RUBRIC_LABELS = {
  star: 'STAR structure',
  clarity: 'Clarity',
  specificity: 'Specificity',
  conciseness: 'Conciseness',
  correctness: 'Correctness',
  efficiency: 'Efficiency',
  readability: 'Readability',
  edge_cases: 'Edge cases',
}

/** Full feedback card shown under a graded answer. */
export function FeedbackCard({ score, feedback }) {
  if (!feedback) {
    return (
      <div className="feedback-card muted-card">
        Feedback isn’t available for this answer.
      </div>
    )
  }
  const { strengths, improvements, filler_words, suggestion } = feedback
  const dims = Object.keys(RUBRIC_LABELS).filter((k) => typeof feedback[k] === 'number')
  return (
    <div className="feedback-card">
      <div className="feedback-head">
        <ScoreRing score={score} size={56} />
        <div className="rubrics">
          {dims.map((k) => (
            <RubricBar key={k} label={RUBRIC_LABELS[k]} value={feedback[k]} />
          ))}
        </div>
      </div>

      {typeof filler_words === 'number' && (
        <div className="filler-note">
          Filler words detected: <strong>{filler_words}</strong>
        </div>
      )}

      <div className="feedback-cols">
        {strengths?.length > 0 && (
          <div>
            <div className="fb-label good">Strengths</div>
            <ul>{strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
        {improvements?.length > 0 && (
          <div>
            <div className="fb-label bad">Improve</div>
            <ul>{improvements.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
      </div>

      {suggestion && (
        <div className="suggestion">
          <strong>Tip:</strong> {suggestion}
        </div>
      )}
    </div>
  )
}

export { scoreColor }
