/**
 * ACROCARE — Reusable UI Components
 * Button, Badge, Card, Spinner, Modal, Toast, Avatar, EmptyState, StatCard
 */
import React from 'react';
import { statusColor, statusLabel, getInitials, clsx } from '../utils/format';

/* ─── Button ─────────────────────────────────────────────────────────────── */
export function Button({
  children, variant = 'primary', size = 'md', disabled, loading, onClick, type = 'button', className = '', id,
}) {
  const base = 'btn';
  const variants = {
    primary: 'btn-primary',
    secondary: 'btn-secondary',
    danger: 'btn-danger',
    ghost: 'btn-ghost',
    outline: 'btn-outline',
  };
  const sizes = { sm: 'btn-sm', md: '', lg: 'btn-lg' };
  return (
    <button
      id={id}
      type={type}
      className={clsx(base, variants[variant], sizes[size], className)}
      disabled={disabled || loading}
      onClick={onClick}
    >
      {loading ? <span className="spinner-xs" aria-label="Loading" /> : null}
      {children}
    </button>
  );
}

/* ─── Badge ──────────────────────────────────────────────────────────────── */
export function Badge({ status, label, color }) {
  const c = color || statusColor(status);
  const lbl = label || statusLabel(status);
  return (
    <span
      className="badge"
      style={{ '--badge-color': c, background: `${c}22`, color: c, borderColor: `${c}44` }}
    >
      <span className="badge-dot" style={{ background: c }} />
      {lbl}
    </span>
  );
}

/* ─── Card ───────────────────────────────────────────────────────────────── */
export function Card({ children, className = '', hover = false, onClick }) {
  return (
    <div className={clsx('card', hover && 'card-hover', className)} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action }) {
  return (
    <div className="card-header">
      <div>
        <h3 className="card-title">{title}</h3>
        {subtitle && <p className="card-subtitle">{subtitle}</p>}
      </div>
      {action && <div className="card-action">{action}</div>}
    </div>
  );
}

/* ─── Spinner ────────────────────────────────────────────────────────────── */
export function Spinner({ size = 'md', label = 'Loading…' }) {
  return (
    <div className={clsx('spinner-wrap', `spinner-${size}`)} role="status" aria-label={label}>
      <div className="spinner" />
      {size !== 'sm' && <span className="spinner-label">{label}</span>}
    </div>
  );
}

/* ─── PageLoader ─────────────────────────────────────────────────────────── */
export function PageLoader() {
  return (
    <div className="page-loader">
      <div className="logo-mark-pulse">AC</div>
      <Spinner size="md" label="Loading ACROCARE…" />
    </div>
  );
}

/* ─── Modal ──────────────────────────────────────────────────────────────── */
export function Modal({ open, onClose, title, children, size = 'md' }) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className={clsx('modal', `modal-${size}`)} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="modal-title" className="modal-title">{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

/* ─── Toast (simple in-component alert) ─────────────────────────────────── */
export function Alert({ type = 'info', message, onClose }) {
  if (!message) return null;
  const icons = { info: 'ℹ️', success: '✅', warning: '⚠️', error: '❌' };
  return (
    <div className={clsx('alert', `alert-${type}`)} role="alert">
      <span className="alert-icon">{icons[type]}</span>
      <span className="alert-message">{message}</span>
      {onClose && <button className="alert-close" onClick={onClose} aria-label="Dismiss">✕</button>}
    </div>
  );
}

/* ─── Avatar ─────────────────────────────────────────────────────────────── */
export function Avatar({ name = '', size = 'md', color }) {
  const hue = name.charCodeAt(0) % 360 || 200;
  const bg = color || `hsl(${hue}, 55%, 40%)`;
  return (
    <div className={clsx('avatar', `avatar-${size}`)} style={{ background: bg }} aria-label={name}>
      {getInitials(name)}
    </div>
  );
}

/* ─── EmptyState ─────────────────────────────────────────────────────────── */
export function EmptyState({ icon = '📭', title, description, action }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <h3 className="empty-title">{title}</h3>
      {description && <p className="empty-desc">{description}</p>}
      {action}
    </div>
  );
}

/* ─── StatCard ───────────────────────────────────────────────────────────── */
export function StatCard({ icon, label, value, sub, color = 'var(--color-secondary)' }) {
  return (
    <div className="stat-card" style={{ '--stat-color': color }}>
      <div className="stat-icon">{icon}</div>
      <div className="stat-body">
        <div className="stat-value">{value ?? '—'}</div>
        <div className="stat-label">{label}</div>
        {sub && <div className="stat-sub">{sub}</div>}
      </div>
    </div>
  );
}

/* ─── FormField ──────────────────────────────────────────────────────────── */
export function FormField({ label, error, children, required }) {
  return (
    <div className="form-field">
      {label && (
        <label className="form-label">
          {label}{required && <span className="form-required"> *</span>}
        </label>
      )}
      {children}
      {error && <span className="form-error">{error}</span>}
    </div>
  );
}

/* ─── Input ──────────────────────────────────────────────────────────────── */
export function Input({ id, type = 'text', placeholder, value, onChange, required, min, max, step, disabled, autoComplete }) {
  return (
    <input
      id={id}
      type={type}
      className="input"
      placeholder={placeholder}
      value={value}
      onChange={onChange}
      required={required}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      autoComplete={autoComplete}
    />
  );
}

/* ─── Select ─────────────────────────────────────────────────────────────── */
export function Select({ id, value, onChange, children, disabled }) {
  return (
    <select id={id} className="input" value={value} onChange={onChange} disabled={disabled}>
      {children}
    </select>
  );
}

/* ─── Textarea ───────────────────────────────────────────────────────────── */
export function Textarea({ id, value, onChange, placeholder, rows = 4, disabled }) {
  return (
    <textarea
      id={id}
      className="input textarea"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={rows}
      disabled={disabled}
    />
  );
}

/* ─── SectionHeader ──────────────────────────────────────────────────────── */
export function SectionHeader({ title, description, action }) {
  return (
    <div className="section-header">
      <div>
        <h2 className="section-title">{title}</h2>
        {description && <p className="section-desc">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/* ─── LiveTimer ──────────────────────────────────────────────────────────── */
export function LiveTimer({ startIso, scheduledEndIso }) {
  const [elapsed, setElapsed] = React.useState(0);
  const [scheduled, setScheduled] = React.useState(0);

  React.useEffect(() => {
    const start = new Date(startIso).getTime();
    const end = scheduledEndIso ? new Date(scheduledEndIso).getTime() : null;
    if (end) setScheduled(Math.round((end - start) / 1000));

    const tick = () => setElapsed(Math.floor((Date.now() - start) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startIso, scheduledEndIso]);

  const pct = scheduled > 0 ? Math.min((elapsed / scheduled) * 100, 100) : 0;
  const over = scheduled > 0 && elapsed > scheduled;
  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className={clsx('live-timer', over && 'live-timer-over')}>
      <div className="timer-row">
        <span className="timer-label">{over ? '⚠ Overrun' : '⏱ Elapsed'}</span>
        <span className="timer-value">{fmt(elapsed)}</span>
      </div>
      {scheduled > 0 && (
        <>
          <div className="timer-bar-bg">
            <div
              className={clsx('timer-bar-fill', over && 'timer-bar-over')}
              style={{ width: `${pct}%` }}
            />
          </div>
          <div className="timer-row timer-row-sm">
            <span>Scheduled: {fmt(scheduled)}</span>
            {over && <span className="timer-over-label">+{fmt(elapsed - scheduled)}</span>}
          </div>
        </>
      )}
    </div>
  );
}
