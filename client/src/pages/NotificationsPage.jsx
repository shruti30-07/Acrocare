/**
 * ACROCARE — Notifications Page (all roles)
 */
import React from 'react';
import { useNotifications } from '../context/NotifContext';
import { Button, EmptyState } from '../components/UI';
import { formatTimeAgo } from '../utils/format';

export default function NotificationsPage() {
  const { notifications, markRead, markAllRead, unreadCount } = useNotifications() || {};

  if (!notifications) return null;

  const typeIcon = (type) => {
    const map = {
      APPOINTMENT_BOOKED: '📅', APPOINTMENT_CANCELLED: '❌',
      SESSION_STARTED: '▶', SESSION_OVERRUN: '⚠️', SESSION_ESCALATED: '🚨',
      SESSION_COMPLETED: '✅', WAITLIST_OFFER: '🎯', WAITLIST_EXPIRED: '⏰',
      SLOT_FREED: '🔓',
    };
    return map[type] || '🔔';
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="page-desc">
            {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
          </p>
        </div>
        {unreadCount > 0 && (
          <Button id="mark-all-read-btn" variant="ghost" onClick={markAllRead}>
            Mark all as read
          </Button>
        )}
      </div>

      {notifications.length === 0 ? (
        <EmptyState icon="🔔" title="No notifications yet" description="You'll see real-time updates here." />
      ) : (
        <div className="notif-list">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`notif-item ${!n.is_read ? 'notif-unread' : ''}`}
              onClick={() => !n.is_read && markRead(n.id)}
              role="button"
              tabIndex={0}
            >
              <div className="notif-icon-col">{typeIcon(n.type)}</div>
              <div className="notif-body">
                <p className="notif-msg">{n.message}</p>
                <span className="notif-time">{formatTimeAgo(n.created_at)}</span>
              </div>
              {!n.is_read && <div className="notif-unread-dot" aria-label="Unread" />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
