import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { apiError } from '../api'
import { endInterview, getInterview, postAnswer } from '../interviews'
import { FeedbackCard } from '../components/Feedback'
import CodePanel from '../components/CodePanel'
import AVPanel from '../components/AVPanel'
import SessionReport from '../components/SessionReport'
import TopBar from '../components/TopBar'

export default function Interview() {
  const { id } = useParams()
  const nav = useNavigate()

  const [interview, setInterview] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [ending, setEnding] = useState(false)
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [avOn, setAvOn] = useState(false)

  const bottomRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    let alive = true
    getInterview(id)
      .then(async (data) => {
        if (!alive) return
        setInterview(data)
        setMessages(data.messages || [])
        if (data.status === 'completed') {
          // end is idempotent — returns the stored report.
          const rep = await endInterview(id).catch(() => null)
          if (alive && rep) setReport(rep.report || { overall: rep.overall_score, summary: rep.summary })
        }
      })
      .catch((e) => alive && setError(apiError(e, 'Could not load this interview.')))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending, report])

  const completed = interview?.status === 'completed'
  const isCoding = interview?.interview_type === 'coding'

  const send = async (explicit) => {
    const text = (typeof explicit === 'string' ? explicit : input).trim()
    if (!text || sending || completed) return
    if (typeof explicit !== 'string') setInput('')
    setError('')
    setSending(true)
    const pendingId = `pending-${Date.now()}`
    setMessages((m) => [...m, { id: pendingId, role: 'user', content: text, _pending: true }])
    try {
      const res = await postAnswer(id, text)
      setMessages((m) => {
        const without = m.filter((x) => x.id !== pendingId)
        return [...without, res.answer, res.question]
      })
    } catch (e) {
      setMessages((m) => m.filter((x) => x.id !== pendingId))
      if (typeof explicit !== 'string') setInput(text) // let them retry
      setError(apiError(e, 'Could not submit your answer.'))
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const finish = async () => {
    if (ending) return
    setEnding(true)
    setError('')
    try {
      const res = await endInterview(id)
      setReport(res.report || { overall: res.overall_score, summary: res.summary })
      setInterview((iv) => ({ ...iv, status: 'completed', overall_score: res.overall_score }))
    } catch (e) {
      setError(apiError(e, 'Could not generate the report.'))
    } finally {
      setEnding(false)
    }
  }

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  if (loading) {
    return (
      <>
        <TopBar />
        <div className="page"><div className="muted">Loading…</div></div>
      </>
    )
  }

  return (
    <>
      <TopBar />
      <div className="page interview-page">
        <div className="interview-head">
          <div>
            <h1>{interview?.title}</h1>
            <div className="chips">
              <span className="chip">{interview?.interview_type}</span>
              <span className="chip">{interview?.difficulty}</span>
              {interview?.role && <span className="chip">{interview.role}</span>}
              <span className={`chip ${completed ? 'chip-done' : 'chip-live'}`}>
                {completed ? 'Completed' : 'Live'}
              </span>
            </div>
          </div>
          {!completed && (
            <button className="btn btn-ghost" onClick={finish} disabled={ending}>
              {ending ? 'Scoring…' : 'End & get report'}
            </button>
          )}
        </div>

        {error && <div className="alert error">{error}</div>}

        <div className="chat">
          {messages.map((m) =>
            m.role === 'assistant' ? (
              <div key={m.id} className="turn interviewer">
                <div className="turn-who">IRA</div>
                <div className="bubble">{m.content}</div>
              </div>
            ) : (
              <div key={m.id} className="turn candidate">
                <div className="turn-who">You</div>
                <div className={`bubble ${m._pending ? 'pending' : ''}`}>{m.content}</div>
                {m.feedback && <FeedbackCard score={m.overall_score} feedback={m.feedback} />}
              </div>
            ),
          )}
          {sending && (
            <div className="turn interviewer">
              <div className="turn-who">IRA</div>
              <div className="bubble typing"><span /><span /><span /></div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {report && (
          <SessionReport
            report={report}
            score={interview?.overall_score ?? report.overall}
            onDone={() => nav('/history')}
          />
        )}

        {!completed &&
          (isCoding ? (
            <CodePanel onSubmit={(content) => send(content)} disabled={sending} />
          ) : (
            <>
              <button
                className="av-toggle"
                onClick={() => setAvOn((v) => !v)}
                aria-pressed={avOn}
              >
                {avOn ? '✕ Hide camera & voice' : '🎥 Practice with camera & voice'}
              </button>
              {avOn && (
                <AVPanel
                  onTranscript={(t) =>
                    setInput((prev) => (prev ? prev.trim() + ' ' : '') + t)
                  }
                  disabled={sending}
                />
              )}
              <div className={`composer ${avOn ? 'no-stick' : ''}`}>
                <textarea
                  ref={inputRef}
                  rows={3}
                  placeholder="Type or speak your answer…  (Enter to send, Shift+Enter for a new line)"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onKey}
                  disabled={sending}
                />
                <button className="btn" onClick={() => send()} disabled={sending || !input.trim()}>
                  Send
                </button>
              </div>
            </>
          ))}
      </div>
    </>
  )
}
