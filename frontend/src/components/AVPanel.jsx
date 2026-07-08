import { useEffect, useRef, useState } from 'react'
import { useSpeech } from '../hooks/useSpeech'

function pickMime() {
  const opts = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
  for (const m of opts) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m }
    }
  }
  return {}
}

function mmss(total) {
  const m = Math.floor(total / 60)
  const s = String(total % 60).padStart(2, '0')
  return `${m}:${s}`
}

/**
 * Audio/video practice panel for spoken answers.
 *  - Live camera self-view (get comfortable on camera).
 *  - Speak your answer → transcribed into the answer box (Web Speech API).
 *  - Optional video recording you can play back to review yourself.
 *
 * onTranscript(text) receives finalized spoken text to insert into the answer.
 */
export default function AVPanel({ onTranscript, disabled }) {
  const [stream, setStream] = useState(null)
  const [camError, setCamError] = useState('')
  const [starting, setStarting] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recURL, setRecURL] = useState('')
  const [secs, setSecs] = useState(0)

  const videoRef = useRef(null)
  const recRef = useRef(null)
  const chunksRef = useRef([])
  const timerRef = useRef(null)
  const streamRef = useRef(null)

  const {
    supported: micSupported,
    listening,
    interim,
    error: micError,
    start: micStart,
    stop: micStop,
  } = useSpeech({ onFinal: (t) => onTranscript?.(t) })

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream
  }, [stream])

  // Tear everything down on unmount.
  useEffect(() => {
    return () => {
      clearInterval(timerRef.current)
      try {
        if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
      } catch { /* noop */ }
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const enableCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError('This browser cannot access the camera. Try Chrome or Edge.')
      return
    }
    setStarting(true)
    setCamError('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: true,
      })
      streamRef.current = s
      setStream(s)
    } catch (e) {
      const msg =
        e.name === 'NotAllowedError'
          ? 'Camera/mic permission was denied. Click the camera icon in your address bar → Allow, then retry.'
          : e.name === 'NotFoundError'
          ? 'No camera or microphone was found on this device.'
          : `Could not start the camera: ${e.message}`
      setCamError(msg)
    } finally {
      setStarting(false)
    }
  }

  const disableCamera = () => {
    if (recording) stopRecording()
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setStream(null)
  }

  const startRecording = () => {
    if (!stream) return
    chunksRef.current = []
    setRecURL('')
    let mr
    try {
      mr = new MediaRecorder(stream, pickMime())
    } catch {
      mr = new MediaRecorder(stream)
    }
    mr.ondataavailable = (e) => {
      if (e.data && e.data.size) chunksRef.current.push(e.data)
    }
    mr.onstop = () => {
      if (chunksRef.current.length) {
        const blob = new Blob(chunksRef.current, { type: chunksRef.current[0].type || 'video/webm' })
        setRecURL(URL.createObjectURL(blob))
      }
    }
    mr.start()
    recRef.current = mr
    setRecording(true)
    setSecs(0)
    timerRef.current = setInterval(() => setSecs((s) => s + 1), 1000)
  }

  const stopRecording = () => {
    clearInterval(timerRef.current)
    try {
      if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
    } catch { /* noop */ }
    setRecording(false)
  }

  return (
    <div className="av-panel">
      <div className="av-row">
        <div className="av-stage">
          {stream ? (
            <video ref={videoRef} className="av-video" autoPlay muted playsInline />
          ) : (
            <div className="av-placeholder">
              <span>📷</span>
              <p>Turn on your camera to practice on-screen presence.</p>
              <button className="btn" onClick={enableCamera} disabled={starting || disabled}>
                {starting ? 'Starting…' : 'Enable camera & mic'}
              </button>
            </div>
          )}
          {recording && (
            <div className="av-recbadge">● REC {mmss(secs)}</div>
          )}
        </div>

        {stream && (
          <div className="av-controls">
            {!recording ? (
              <button className="btn btn-ghost" onClick={startRecording} disabled={disabled}>
                ⏺ Record
              </button>
            ) : (
              <button className="btn" onClick={stopRecording}>■ Stop recording</button>
            )}
            <button className="btn btn-ghost" onClick={disableCamera} disabled={disabled}>
              Turn off camera
            </button>
          </div>
        )}
      </div>

      {camError && <div className="alert error">{camError}</div>}

      {recURL && (
        <div className="av-replay">
          <div className="av-replay-label">Your recorded answer — review your delivery:</div>
          <video className="av-video" src={recURL} controls playsInline />
        </div>
      )}

      <div className="av-speak">
        {micSupported ? (
          <>
            {!listening ? (
              <button className="btn speak-btn" onClick={micStart} disabled={disabled}>
                🎤 Speak your answer
              </button>
            ) : (
              <button className="btn speak-btn listening" onClick={micStop}>
                ● Listening… tap to finish
              </button>
            )}
            {listening && (
              <span className="av-interim">{interim || 'Go ahead — I’m listening…'}</span>
            )}
          </>
        ) : (
          <span className="muted">
            Speech-to-text needs Chrome or Edge. You can still type your answer below.
          </span>
        )}
      </div>
      {micError && <div className="alert error">{micError}</div>}
    </div>
  )
}
