import { useEffect, useRef } from 'react'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID

/**
 * Renders the official Google Sign-In button using Google Identity Services
 * (the GIS script is loaded in index.html). When the user picks an account,
 * Google hands us an ID token (`credential`) which we pass up to `onCredential`.
 *
 * Renders nothing if VITE_GOOGLE_CLIENT_ID is not set.
 */
export default function GoogleButton({ onCredential }) {
  const ref = useRef(null)

  useEffect(() => {
    if (!CLIENT_ID) return
    let cancelled = false

    const tryRender = () => {
      if (cancelled) return
      if (window.google?.accounts?.id && ref.current) {
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (resp) => onCredential(resp.credential),
        })
        window.google.accounts.id.renderButton(ref.current, {
          theme: 'outline',
          size: 'large',
          width: 320,
          text: 'continue_with',
        })
      } else {
        // GIS script may still be loading — retry shortly.
        setTimeout(tryRender, 300)
      }
    }
    tryRender()
    return () => {
      cancelled = true
    }
  }, [onCredential])

  if (!CLIENT_ID) return null
  return <div className="google-btn" ref={ref} />
}
