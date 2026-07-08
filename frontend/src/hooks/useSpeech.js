import { useCallback, useEffect, useRef, useState } from 'react'

// Web Speech API (Chrome/Edge). Firefox/Safari don't support it reliably.
const SR =
  typeof window !== 'undefined' &&
  (window.SpeechRecognition || window.webkitSpeechRecognition)

/**
 * Speech-to-text hook for spoken-answer practice.
 *
 * onFinal(text) is called with the full transcript when the user stops.
 * `interim` holds the live (in-progress) transcript for display.
 */
export function useSpeech({ onFinal } = {}) {
  const [supported] = useState(Boolean(SR))
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState('')

  const recRef = useRef(null)
  const finalRef = useRef('')
  const listeningRef = useRef(false)
  const manualStop = useRef(false)
  const onFinalRef = useRef(onFinal)
  onFinalRef.current = onFinal

  useEffect(() => {
    if (!SR) return undefined
    const r = new SR()
    r.lang = 'en-US'
    r.continuous = true
    r.interimResults = true

    r.onresult = (e) => {
      let interimText = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript
        if (e.results[i].isFinal) finalRef.current += t + ' '
        else interimText += t
      }
      setInterim(interimText)
    }
    r.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setError('Microphone access is blocked. Allow it in your browser to speak your answer.')
        listeningRef.current = false
        setListening(false)
      } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        setError(`Speech error: ${ev.error}`)
      }
    }
    r.onend = () => {
      // Chrome ends the session on silence; restart if the user is still holding.
      if (listeningRef.current && !manualStop.current) {
        try { r.start() } catch { /* already starting */ }
        return
      }
      manualStop.current = false
      setListening(false)
      setInterim('')
      const text = finalRef.current.trim()
      finalRef.current = ''
      if (text) onFinalRef.current?.(text)
    }

    recRef.current = r
    return () => {
      listeningRef.current = false
      try { r.abort() } catch { /* noop */ }
    }
  }, [])

  const start = useCallback(() => {
    if (!recRef.current || listeningRef.current) return
    setError('')
    finalRef.current = ''
    setInterim('')
    listeningRef.current = true
    manualStop.current = false
    setListening(true)
    try {
      recRef.current.start()
    } catch {
      /* start() throws if called twice quickly — safe to ignore */
    }
  }, [])

  const stop = useCallback(() => {
    if (!recRef.current || !listeningRef.current) return
    listeningRef.current = false
    manualStop.current = true
    try { recRef.current.stop() } catch { /* noop */ }
  }, [])

  return { supported, listening, interim, error, start, stop }
}
