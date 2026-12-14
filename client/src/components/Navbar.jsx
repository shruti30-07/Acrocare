/**
 * ACROCARE — Navbar Component
 */
import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWs } from '../context/WsContext';
import { useNotifications } from '../context/NotifContext';
import { Avatar } from './UI';
import { roleLabel } from '../utils/format';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { connected } = useWs();
  const { unreadCount } = useNotifications() || {};
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const isActive = (path) => location.pathname.startsWith(path);

  if (!user) return null;

  const navLinks = {
    student: [
      { to: '/student', label: '🏠 Dashboard' },
      { to: '/student/counsellors', label: '👥 Counsellors' },
      { to: '/student/appointments', label: '📅 My Appointments' },
      { to: '/student/waitlist', label: '⏳ Waitlist' },
    ],
    counsellor: [
      { to: '/counsellor', label: '🏠 Dashboard' },
      { to: '/counsellor/availability', label: '🗓 Availability' },
      { to: '/counsellor/sessions', label: '▶ Sessions' },
      { to: '/counsellor/wellness', label: '💚 Wellness Records' },
    ],
    admin: [
      { to: '/admin', label: '🏠 Dashboard' },
      { to: '/admin/users', label: '👥 Users' },
      { to: '/admin/counsellors', label: '🎓 Counsellors' },
      { to: '/admin/appointments', label: '📅 Appointments' },
    ],
  };

  const links = navLinks[user.role] || [];

  return (
    <nav className="navbar" role="navigation" aria-label="Main navigation">
      <div className="navbar-inner">
        {/* Brand */}
        <Link to={`/${user.role}`} className="navbar-brand" aria-label="ACROCARE Home">
          <div className="brand-mark">AC</div>
          <div className="brand-text">
            <span className="brand-name">ACROCARE</span>
            <span className="brand-tagline">Counselling System</span>
          </div>
        </Link>

        {/* Desktop nav links */}
        <ul className="navbar-links" role="list">
          {links.map((l) => (
            <li key={l.to}>
              <Link
                to={l.to}
                className={`navbar-link ${isActive(l.to) ? 'navbar-link-active' : ''}`}
                end={l.to === `/${user.role}`}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        {/* Right section */}
        <div className="navbar-right">
          {/* WS indicator */}
          <div
            className={`ws-dot ${connected ? 'ws-connected' : 'ws-disconnected'}`}
            title={connected ? 'Real-time connected' : 'Disconnected — reconnecting…'}
            aria-label={connected ? 'Real-time connected' : 'Disconnected'}
          />

          {/* Notifications */}
          <Link to={`/${user.role}/notifications`} className="notif-btn" aria-label={`${unreadCount} unread notifications`}>
            🔔
            {unreadCount > 0 && <span className="notif-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
          </Link>

          {/* User menu */}
          <div className="user-menu" onClick={() => setMenuOpen((o) => !o)}>
            <Avatar name={user.name} size="sm" />
            <div className="user-info">
              <span className="user-name">{user.name}</span>
              <span className="user-role">{roleLabel(user.role)}</span>
            </div>
            <span className="chevron">{menuOpen ? '▲' : '▼'}</span>
          </div>

          {menuOpen && (
            <div className="dropdown" role="menu">
              <div className="dropdown-header">
                <strong>{user.name}</strong>
                <span>{user.email}</span>
              </div>
              <hr className="dropdown-divider" />
              <button className="dropdown-item" onClick={handleLogout} role="menuitem">
                🚪 Sign Out
              </button>
            </div>
          )}
        </div>

        {/* Mobile hamburger */}
        <button
          className="navbar-hamburger"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          {menuOpen ? '✕' : '☰'}
        </button>
      </div>

      {/* Mobile menu */}
      {menuOpen && (
        <div className="mobile-menu">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="mobile-link" onClick={() => setMenuOpen(false)}>
              {l.label}
            </Link>
          ))}
          <button className="mobile-link mobile-logout" onClick={handleLogout}>🚪 Sign Out</button>
        </div>
      )}
    </nav>
  );
}
