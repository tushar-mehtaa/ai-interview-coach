import { createContext, useContext, useEffect, useState } from 'react'
import api, { tokens } from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // On first load, if we have a token, hydrate the current user.
  useEffect(() => {
    if (!tokens.access() && !tokens.refresh()) {
      setLoading(false)
      return
    }
    api
      .get('/api/auth/me')
      .then((r) => setUser(r.data))
      .catch(() => {
        tokens.clear()
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const adopt = (data, remember) => {
    tokens.set(data.access_token, data.refresh_token, remember)
    setUser(data.user)
    return data.user
  }

  const login = async (email, password, remember) => {
    const r = await api.post('/api/auth/login', { email, password, remember_me: remember })
    return adopt(r.data, remember)
  }

  const signup = async ({ email, password, full_name }) => {
    const r = await api.post('/api/auth/register', { email, password, full_name })
    // Persist the session (localStorage) so a new account stays signed in
    // across browser restarts instead of vanishing when the tab closes.
    return adopt(r.data, true)
  }

  const googleLogin = async (credential, remember) => {
    const r = await api.post('/api/auth/google', { credential, remember_me: remember })
    return adopt(r.data, remember)
  }

  const logout = async () => {
    try {
      await api.post('/api/auth/logout')
    } catch {
      /* logout is best-effort; tokens are cleared regardless */
    }
    tokens.clear()
    setUser(null)
  }

  const reloadUser = async () => {
    const r = await api.get('/api/auth/me')
    setUser(r.data)
    return r.data
  }

  return (
    <AuthContext.Provider
      value={{ user, loading, login, signup, googleLogin, logout, reloadUser }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
