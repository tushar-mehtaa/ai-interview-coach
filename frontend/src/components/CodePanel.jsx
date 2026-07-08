import { useEffect, useState } from 'react'
import Editor from '@monaco-editor/react'
import { apiError } from '../api'
import { getLanguages, runCode } from '../interviews'

const STARTERS = {
  python: '# Write your solution here\n\ndef solve():\n    pass\n\nsolve()\n',
  javascript: '// Write your solution here\n\nfunction solve() {\n}\n\nsolve()\n',
}

const MONACO_LANG = { python: 'python', javascript: 'javascript' }

/**
 * Coding-round work area: Monaco editor + language picker + Run (local sandbox)
 * + output console. Submitting hands the code (and last run output) back to the
 * parent as the answer to be scored.
 */
export default function CodePanel({ onSubmit, disabled }) {
  const [languages, setLanguages] = useState([])
  const [language, setLanguage] = useState('python')
  const [code, setCode] = useState(STARTERS.python)
  const [stdin, setStdin] = useState('')
  const [result, setResult] = useState(null)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [lastRun, setLastRun] = useState('')

  useEffect(() => {
    getLanguages()
      .then((langs) => {
        setLanguages(langs)
        if (langs.length && !langs.find((l) => l.language === 'python')) {
          setLanguage(langs[0].language)
          setCode(STARTERS[langs[0].language] || '')
        }
      })
      .catch(() => {})
  }, [])

  const changeLanguage = (lang) => {
    setLanguage(lang)
    // Only replace the buffer if the user hasn't diverged from a starter.
    if (Object.values(STARTERS).includes(code) || !code.trim()) {
      setCode(STARTERS[lang] || '')
    }
  }

  const run = async () => {
    setRunning(true)
    setError('')
    try {
      const res = await runCode(language, code, stdin)
      setResult(res)
      const out = res.timed_out
        ? res.stderr
        : [res.stdout, res.stderr].filter(Boolean).join('\n')
      setLastRun(`$ ${language}\n${out || '(no output)'}\n[exit ${res.code ?? '—'}]`)
    } catch (e) {
      setError(apiError(e, 'Could not run your code.'))
    } finally {
      setRunning(false)
    }
  }

  const submit = () => {
    const parts = [`\`\`\`${language}\n${code}\n\`\`\``]
    if (lastRun) parts.push(`Execution output:\n${lastRun}`)
    onSubmit(parts.join('\n\n'))
  }

  return (
    <div className="code-panel">
      <div className="code-toolbar">
        <select
          className="lang-select"
          value={language}
          onChange={(e) => changeLanguage(e.target.value)}
          disabled={disabled}
        >
          {languages.map((l) => (
            <option key={l.language} value={l.language}>
              {l.language} {l.version ? `(${l.version})` : ''}
            </option>
          ))}
        </select>
        <div className="code-toolbar-actions">
          <button className="btn btn-ghost run-btn" onClick={run} disabled={running || disabled}>
            {running ? 'Running…' : '▶ Run'}
          </button>
          <button className="btn submit-btn" onClick={submit} disabled={disabled || !code.trim()}>
            Submit solution
          </button>
        </div>
      </div>

      <div className="editor-wrap">
        <Editor
          height="320px"
          language={MONACO_LANG[language] || 'plaintext'}
          theme="vs-dark"
          value={code}
          onChange={(v) => setCode(v ?? '')}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            scrollBeyondLastLine: false,
            tabSize: 4,
            automaticLayout: true,
          }}
        />
      </div>

      <details className="stdin-box">
        <summary>Custom input (stdin)</summary>
        <textarea
          rows={2}
          value={stdin}
          onChange={(e) => setStdin(e.target.value)}
          placeholder="Optional input passed to your program's stdin"
        />
      </details>

      {error && <div className="alert error">{error}</div>}

      {lastRun && (
        <pre className={`console-out ${result?.code ? 'has-err' : ''}`}>{lastRun}</pre>
      )}
    </div>
  )
}
