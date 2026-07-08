import { ScoreRing } from './Feedback'

/**
 * End-of-session performance report.
 * `report` is the structured object: { overall, summary, strengths, weaknesses, focus_next }.
 */
export default function SessionReport({ report, score, onDone }) {
  if (!report) return null
  const { summary, strengths, weaknesses, focus_next } = report
  return (
    <div className="panel report">
      <div className="report-head">
        <ScoreRing score={score ?? report.overall} size={84} label="Overall" />
        <div>
          <h2>Interview report</h2>
          {summary && <p className="report-summary">{summary}</p>}
        </div>
      </div>

      <div className="report-cols">
        {strengths?.length > 0 && (
          <div className="report-col">
            <div className="fb-label good">Strengths</div>
            <ul>{strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
        {weaknesses?.length > 0 && (
          <div className="report-col">
            <div className="fb-label bad">Weaknesses</div>
            <ul>{weaknesses.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
        {focus_next?.length > 0 && (
          <div className="report-col">
            <div className="fb-label">Focus next</div>
            <ul>{focus_next.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        )}
      </div>

      {onDone && (
        <div className="actions">
          <button className="btn" onClick={onDone}>View all sessions →</button>
        </div>
      )}
    </div>
  )
}
