/**
 * IRA — interview-page auth (token consumer).
 *
 * Auth itself lives in the React app (http://localhost:5173). This page is
 * launched from the React dashboard, which hands over the JWTs in the URL hash
 * (#at=<access>&rt=<refresh>). Here we just:
 *   - capture & store those tokens,
 *   - attach the Bearer token to protected calls (/api/chat) with auto-refresh,
 *   - send the user back to the React login if there's no valid session.
 *
 * If you serve the React build from the same origin in production, the hash
 * handoff still works unchanged.
 */

const Auth = (() => {
  // Where the React auth app lives. Change for production.
  const FRONTEND_URL = 'http://localhost:5173';
  const LOGIN_URL = FRONTEND_URL + '/login';

  const KEYS = {
    access: 'ira_access_token',
    refresh: 'ira_refresh_token',
    user: 'ira_user',
  };

  function getAccessToken() { return localStorage.getItem(KEYS.access); }
  function getRefreshToken() { return localStorage.getItem(KEYS.refresh); }
  function getUser() {
    try { return JSON.parse(localStorage.getItem(KEYS.user)); } catch { return null; }
  }
  function saveTokens(access, refresh) {
    if (access) localStorage.setItem(KEYS.access, access);
    if (refresh) localStorage.setItem(KEYS.refresh, refresh);
  }
  function clearAll() {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  }

  function parseJwt(token) {
    try {
      const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(base64));
    } catch { return null; }
  }
  function isExpired(token) {
    const p = parseJwt(token);
    if (!p || !p.exp) return true;
    return Date.now() / 1000 > p.exp - 30; // 30s buffer
  }

  function isAuthenticated() {
    return !!(getAccessToken() || getRefreshToken());
  }

  /** Grab tokens handed over by the React dashboard via the URL hash. */
  function captureHashTokens() {
    if (!window.location.hash) return;
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const at = params.get('at');
    const rt = params.get('rt');
    if (at) {
      saveTokens(at, rt || '');
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  async function refreshAccessToken() {
    const rt = getRefreshToken();
    if (!rt) return false;
    try {
      const resp = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: rt }),
      });
      if (!resp.ok) return false;
      const data = await resp.json();
      localStorage.setItem(KEYS.access, data.access_token);
      return true;
    } catch { return false; }
  }

  /** fetch wrapper that adds the Bearer token and refreshes once on 401. */
  async function authFetch(url, options = {}) {
    let token = getAccessToken();
    if (token && isExpired(token)) {
      if (await refreshAccessToken()) token = getAccessToken();
    }
    const headers = { ...(options.headers || {}) };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let resp;
    try { resp = await fetch(url, { ...options, headers }); }
    catch { return null; }

    if (resp.status === 401 && getRefreshToken()) {
      if (await refreshAccessToken()) {
        headers['Authorization'] = `Bearer ${getAccessToken()}`;
        try { resp = await fetch(url, { ...options, headers }); } catch { return null; }
      }
      if (resp.status === 401) {
        clearAll();
        requireLogin();
      }
    }
    return resp;
  }

  /** Load the signed-in user (for the nav pill). Bounces to login if invalid. */
  async function loadUser() {
    if (!isAuthenticated()) { updateNavUI(); return null; }
    const resp = await authFetch('/api/auth/me', { method: 'GET' });
    if (resp && resp.ok) {
      const user = await resp.json();
      localStorage.setItem(KEYS.user, JSON.stringify(user));
      updateNavUI();
      return user;
    }
    updateNavUI();
    return null;
  }

  function logout() {
    fetch('/api/auth/logout', {
      method: 'POST',
      headers: getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {},
    }).catch(() => {});
    clearAll();
    updateNavUI();
  }

  function requireLogin() {
    window.location.href = LOGIN_URL;
  }

  function getInitials(name) {
    if (!name) return '?';
    const p = name.trim().split(/\s+/);
    return ((p[0]?.[0] || '') + (p[1]?.[0] || '')).toUpperCase() || '?';
  }

  function updateNavUI() {
    const user = getUser();
    const navCta = document.getElementById('nav-cta-anon');
    const navUser = document.getElementById('nav-user-auth');
    const loggedIn = isAuthenticated() && user;
    if (navCta) navCta.style.display = loggedIn ? 'none' : 'flex';
    if (navUser) {
      navUser.style.display = loggedIn ? 'flex' : 'none';
      if (loggedIn) {
        const av = navUser.querySelector('.nav-avatar');
        const un = navUser.querySelector('.nav-username');
        if (av) av.textContent = getInitials(user.full_name || user.email);
        if (un) un.textContent = user.full_name || user.email.split('@')[0];
      }
    }
  }

  return {
    isAuthenticated,
    authFetch,
    loadUser,
    logout,
    requireLogin,
    updateNavUI,
    getUser,
    getAccessToken,
  };
})();

/** Switch views (used by the nav sign-out → landing). */
function showView(id) {
  if (typeof window.show === 'function') { window.show(id); return; }
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  const el = document.getElementById(id);
  if (el) el.classList.add('active');
  window.scrollTo(0, 0);
}

// Run on load (script is at the end of <body>, so the DOM is ready).
Auth_init();
function Auth_init() {
  // capture handoff tokens, then hydrate the nav pill from /me.
  (function () {
    const params = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));
    if (params.get('at')) {
      localStorage.setItem('ira_access_token', params.get('at'));
      if (params.get('rt')) localStorage.setItem('ira_refresh_token', params.get('rt'));
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  })();
  Auth.loadUser();
  Auth.updateNavUI();
}
