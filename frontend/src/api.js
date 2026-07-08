import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

const ACCESS = 'ira_access'
const REFRESH = 'ira_refresh'

/**
 * Token storage. "Remember me" decides where tokens live:
 *   - localStorage   → survives browser restarts
 *   - sessionStorage → cleared when the tab/window closes
 * Reads check both so we don't care which was used.
 */
export const tokens = {
  access: () => localStorage.getItem(ACCESS) || sessionStorage.getItem(ACCESS),
  refresh: () => localStorage.getItem(REFRESH) || sessionStorage.getItem(REFRESH),
  set(access, refresh, remember) {
    this.clear()
    const store = remember ? localStorage : sessionStorage
    if (access) store.setItem(ACCESS, access)
    if (refresh) store.setItem(REFRESH, refresh)
  },
  setAccess(access) {
    // Keep the new access token in whichever store currently holds the refresh token.
    const store = localStorage.getItem(REFRESH) ? localStorage : sessionStorage
    store.setItem(ACCESS, access)
  },
  clear() {
    for (const store of [localStorage, sessionStorage]) {
      store.removeItem(ACCESS)
      store.removeItem(REFRESH)
    }
  },
}

const api = axios.create({ baseURL: API_URL })

// Attach the access token to every request.
api.interceptors.request.use((config) => {
  const t = tokens.access()
  if (t) config.headers.Authorization = `Bearer ${t}`
  return config
})

// On a 401, try refreshing the access token once, then retry the request.
let refreshing = null
api.interceptors.response.use(
  (resp) => resp,
  async (error) => {
    const original = error.config
    const status = error.response?.status
    const canRetry =
      status === 401 &&
      original &&
      !original._retry &&
      tokens.refresh() &&
      !original.url?.includes('/api/auth/refresh')

    if (!canRetry) return Promise.reject(error)

    original._retry = true
    try {
      refreshing =
        refreshing ||
        axios.post(`${API_URL}/api/auth/refresh`, { refresh_token: tokens.refresh() })
      const resp = await refreshing
      refreshing = null
      tokens.setAccess(resp.data.access_token)
      original.headers.Authorization = `Bearer ${resp.data.access_token}`
      return api(original)
    } catch (e) {
      refreshing = null
      tokens.clear()
      return Promise.reject(error)
    }
  },
)

/** Turn an axios error into a human-readable message (handles 422 lists). */
export function apiError(error, fallback = 'Something went wrong. Please try again.') {
  const detail = error?.response?.data?.detail
  if (!detail) return error?.message || fallback
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((e) => e.msg || String(e)).join(' ')
  return fallback
}

export default api
export { API_URL }
