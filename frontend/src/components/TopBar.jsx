import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'

function initials(user) {
  const base = (user?.full_name || user?.email || '?').trim()
  const parts = base.split(/\s+/)
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?'
}

export default function TopBar() {
  const { user, logout } = useAuth()
  const nav = useNavigate()

  const doLogout = async () => {
    await logout()
    nav('/login')
  }

  return (
    <header className="topbar">
      <Link to="/" className="topbar-brand">
        <span className="orb" /> IRA
      </Link>
      <nav className="topbar-nav">
        <Link to="/">Dashboard</Link>
        <Link to="/history">History</Link>
      </nav>
      <div className="topbar-user">
        {user && (
          <>
            {user.avatar_url ? (
              <img className="topbar-avatar" src={user.avatar_url} alt="" referrerPolicy="no-referrer" />
            ) : (
              <span className="topbar-avatar">{initials(user)}</span>
            )}
            <button className="btn-ghost topbar-logout" onClick={doLogout}>
              Log out
            </button>
          </>
        )}
      </div>
    </header>
  )
}
