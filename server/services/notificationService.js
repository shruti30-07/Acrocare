/**
 * ACROCARE — Notification Service
 * Stores notifications in DB and publishes to Redis for WebSocket delivery.
 * IMPORTANT: Never include wellness note content in notifications.
 */
const { query } = require('../config/db');
const { publishEvent, CHANNELS } = require('../config/redis');

/**
 * Create a persistent notification for a user and publish it via Redis.
 */
async function createNotification(userId, type, title, message, data = {}) {
  try {
    // Ensure no wellness note content in data (strip if present)
    const safeData = { ...data };
    delete safeData.sessionNotes;
    delete safeData.followUpNotes;

    const { rows: [notification] } = await query(`
      INSERT INTO notifications (user_id, type, title, message, data)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [userId, type, title, message, JSON.stringify(safeData)]);

    // Publish to Redis for WebSocket delivery
    await publishEvent(CHANNELS.NOTIFICATIONS, {
      targetUserId: userId,
      notification: {
        id: notification.id,
        type,
        title,
        message,
        data: safeData,
        isRead: false,
        createdAt: notification.created_at
      }
    });

    return notification;
  } catch (err) {
    console.error('[createNotification]', err);
    // Don't throw — notification failure should not break core operations
  }
}

/**
 * Get notifications for a user.
 */
async function getNotifications(userId, limit = 50) {
  const { rows } = await query(`
    SELECT * FROM notifications
    WHERE user_id = $1
    ORDER BY created_at DESC
    LIMIT $2
  `, [userId, limit]);
  return rows;
}

/**
 * Mark notification as read.
 */
async function markAsRead(notificationId, userId) {
  await query(`
    UPDATE notifications SET is_read = TRUE
    WHERE id = $1 AND user_id = $2
  `, [notificationId, userId]);
}

/**
 * Mark all notifications as read for a user.
 */
async function markAllAsRead(userId) {
  await query('UPDATE notifications SET is_read = TRUE WHERE user_id = $1', [userId]);
}

/**
 * Broadcast an admin-level event (dashboard stat updates, etc.)
 */
async function broadcastAdmin(type, data) {
  await publishEvent(CHANNELS.ADMIN, { type, data, timestamp: new Date().toISOString() });
}

module.exports = { createNotification, getNotifications, markAsRead, markAllAsRead, broadcastAdmin };
