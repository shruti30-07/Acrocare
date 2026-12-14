/**
 * ACROCARE — Session Routes
 */
const router = require('express').Router();
const { param } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { isCounsellor, isCounsellorOrAdmin } = require('../middleware/rbac');
const sessionService = require('../services/sessionService');

/** POST /api/sessions/:id/start — Counsellor starts a session */
router.post('/:id/start', authenticate, isCounsellor, param('id').isUUID(), validate, async (req, res) => {
  try {
    const result = await sessionService.startSession(req.params.id, req.user.id);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json({ message: 'Session started', appointment: result.appointment });
  } catch (err) {
    console.error('[POST /sessions/:id/start]', err);
    res.status(500).json({ error: 'Failed to start session' });
  }
});

/** POST /api/sessions/:id/end — Counsellor ends a session */
router.post('/:id/end', authenticate, isCounsellor, param('id').isUUID(), validate, async (req, res) => {
  try {
    const result = await sessionService.endSession(req.params.id, req.user.id);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json({
      message: 'Session completed',
      appointment: result.appointment,
      actualDurationMin: result.actualDurationMin,
      scheduledDurationMin: result.scheduledDurationMin
    });
  } catch (err) {
    console.error('[POST /sessions/:id/end]', err);
    res.status(500).json({ error: 'Failed to end session' });
  }
});

/** GET /api/sessions/active — Get active sessions */
router.get('/active', authenticate, isCounsellorOrAdmin, async (req, res) => {
  try {
    const sessions = await sessionService.getActiveSessions();
    // For counsellors: filter to their own sessions only
    if (req.user.role === 'counsellor') {
      const { query } = require('../config/db');
      const { rows } = await query('SELECT id FROM counsellors WHERE user_id = $1', [req.user.id]);
      const counsellorId = rows[0]?.id;
      return res.json({ sessions: sessions.filter(s => s.counsellor_id === counsellorId) });
    }
    res.json({ sessions });
  } catch (err) {
    console.error('[GET /sessions/active]', err);
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

module.exports = router;
