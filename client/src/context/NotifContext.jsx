/**
 * ACROCARE — Notifications Context
 * Fetches initial notifications; enriches with real-time WS events.
 */
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { notificationsApi } from '../services/api';
import { useWs } from './WsContext';
import { useAuth } from './AuthContext';

const NotifContext = createContext(null);

export function NotifProvider({ children }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { subscribe } = useWs();
  const { user } = useAuth();

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await notificationsApi.list();
      setNotifications(data.notifications || []);
      setUnreadCount((data.notifications || []).filter((n) => !n.is_read).length);
    } catch { /* ignore */ }
  }, [user]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  // Real-time new notifications
  useEffect(() => {
    const unsub = subscribe('NOTIFICATION', (msg) => {
      setNotifications((prev) => [msg.data, ...prev]);
      setUnreadCount((c) => c + 1);
    });
    return unsub;
  }, [subscribe]);

  const markRead = useCallback(async (id) => {
    await notificationsApi.markRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  }, []);

  const markAllRead = useCallback(async () => {
    await notificationsApi.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }, []);

  return (
    <NotifContext.Provider value={{ notifications, unreadCount, markRead, markAllRead, refetch: fetchNotifications }}>
      {children}
    </NotifContext.Provider>
  );
}

export function useNotifications() {
  return useContext(NotifContext);
}
