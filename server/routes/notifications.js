/**
 * ACROCARE — Notifications Routes
 */
const router = require('express').Router();
const { param } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const notificationService = require('../services/notificationService');

/** GET /api/notifications */
router.get('/', authenticate, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const notifications = await notificationService.getNotifications(req.user.id, limit);
    const unreadCount = notifications.filter(n => !n.is_read).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    console.error('[GET /notifications]', err);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

/** PUT /api/notifications/:id/read — Mark specific notification as read */
router.put('/:id/read', authenticate, param('id').isUUID(), validate, async (req, res) => {
  try {
    await notificationService.markAsRead(req.params.id, req.user.id);
    res.json({ message: 'Marked as read' });
  } catch (err) {
    console.error('[PUT /notifications/:id/read]', err);
    res.status(500).json({ error: 'Failed to mark as read' });
  }
});

/** PUT /api/notifications/read-all — Mark all as read */
router.put('/read-all', authenticate, async (req, res) => {
  try {
    await notificationService.markAllAsRead(req.user.id);
    res.json({ message: 'All notifications marked as read' });
  } catch (err) {
    console.error('[PUT /notifications/read-all]', err);
    res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

module.exports = router;
