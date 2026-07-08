// Lightweight password-strength estimator (no heavy dependency).
// The first four rules mirror the backend policy; "symbol" is a strength bonus.

const RULES = [
  { label: 'At least 8 characters', test: (v) => v.length >= 8 },
  { label: 'An uppercase letter', test: (v) => /[A-Z]/.test(v) },
  { label: 'A lowercase letter', test: (v) => /[a-z]/.test(v) },
  { label: 'A number', test: (v) => /\d/.test(v) },
  { label: 'A symbol (bonus)', test: (v) => /[^A-Za-z0-9]/.test(v) },
]

const LABELS = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong', 'Very strong']
const COLORS = ['#d8434a', '#d8434a', '#c77a12', '#c77a12', '#179a66', '#179a66']

/** Backend policy: 8+ chars, upper, lower, digit (symbol not required). */
export function meetsPolicy(v) {
  return RULES.slice(0, 4).every((r) => r.test(v || ''))
}

export function strengthScore(v) {
  if (!v) return 0
  return RULES.reduce((n, r) => n + (r.test(v) ? 1 : 0), 0)
}

export default function PasswordStrengthMeter({ value = '' }) {
  const score = strengthScore(value)
  const pct = (score / RULES.length) * 100

  return (
    <div className="pw-meter">
      <div className="pw-bar">
        <div style={{ width: `${pct}%`, background: COLORS[score] }} />
      </div>
      {value && (
        <div className="pw-label" style={{ color: COLORS[score] }}>
          {LABELS[score]}
        </div>
      )}
      <ul className="pw-rules">
        {RULES.map((r) => {
          const ok = r.test(value)
          return (
            <li key={r.label} className={ok ? 'ok' : ''}>
              <span>{ok ? '✓' : '○'}</span> {r.label}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
