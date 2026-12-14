/**
 * ACROCARE — Format Utilities
 */
import { format, formatDistanceToNow, parseISO, differenceInMinutes } from 'date-fns';

export function formatDateTime(dt) {
  if (!dt) return '—';
  try { return format(parseISO(dt), 'dd MMM yyyy, hh:mm a'); }
  catch { return '—'; }
}

export function formatDate(dt) {
  if (!dt) return '—';
  try { return format(parseISO(dt), 'dd MMM yyyy'); }
  catch { return '—'; }
}

export function formatTime(dt) {
  if (!dt) return '—';
  try {
    // If it's a plain time string (HH:MM or HH:MM:SS), prefix with a dummy date
    const str = /^\d{2}:\d{2}/.test(dt) && !dt.includes('T')
      ? `2000-01-01T${dt}`
      : dt;
    return format(parseISO(str), 'hh:mm a');
  } catch { return '—'; }
}

export function formatTimeAgo(dt) {
  if (!dt) return '—';
  try { return formatDistanceToNow(parseISO(dt), { addSuffix: true }); }
  catch { return '—'; }
}

export function durationMin(start, end) {
  if (!start || !end) return 0;
  try {
    // Handle plain time strings like "09:00:00" by adding a dummy date
    const toISO = (t) => /^\d{2}:\d{2}/.test(t) && !t.includes('T') ? `2000-01-01T${t}` : t;
    return Math.max(0, differenceInMinutes(parseISO(toISO(end)), parseISO(toISO(start))));
  } catch { return 0; }
}

export function statusColor(status) {
  const map = {
    SCHEDULED: 'var(--color-scheduled)',
    IN_PROGRESS: 'var(--color-in-progress)',
    OVERRUN: 'var(--color-overrun)',
    ESCALATED: 'var(--color-escalated)',
    COMPLETED: 'var(--color-completed)',
    CANCELLED: 'var(--color-cancelled)',
    WAITING: 'var(--color-waiting)',
    OFFERED: 'var(--color-offered)',
  };
  return map[status] || 'var(--color-text-muted)';
}

export function statusLabel(status) {
  const map = {
    SCHEDULED: 'Scheduled',
    IN_PROGRESS: 'In Progress',
    OVERRUN: 'Overrun',
    ESCALATED: 'Escalated',
    COMPLETED: 'Completed',
    CANCELLED: 'Cancelled',
    WAITING: 'Waiting',
    OFFERED: 'Slot Offered',
  };
  return map[status] || status;
}

export function roleLabel(role) {
  const map = { student: 'Student', counsellor: 'Counsellor', admin: 'Admin' };
  return map[role] || role;
}

export function getInitials(name = '') {
  return name.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

export function clsx(...classes) {
  return classes.filter(Boolean).join(' ');
}
