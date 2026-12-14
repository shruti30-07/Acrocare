/**
 * ACROCARE — Wellness Records Routes (Feature 6: Isolated Wellness Notes)
 * 
 * PRIVACY: Admin access is blocked at service layer, not just here.
 */
const router = require('express').Router();
const { body, param } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { isCounsellor } = require('../middleware/rbac');
const wellnessService = require('../services/wellnessService');

/** GET /api/wellness-records/my — Alias for counsellor's own records list */
router.get('/my', authenticate, isCounsellor, async (req, res) => {
  try {
    const result = await wellnessService.getCounsellorWellnessRecords(req.user.id, req.user.role);
    if (result.error) return res.status(403).json({ error: result.error, code: result.code });
    res.json(result);
  } catch (err) {
    console.error('[GET /wellness-records/my]', err);
    res.status(500).json({ error: 'Failed to fetch wellness records' });
  }
});

/** GET /api/wellness-records — Get counsellor's wellness records list */
router.get('/', authenticate, isCounsellor, async (req, res) => {
  try {
    const result = await wellnessService.getCounsellorWellnessRecords(req.user.id, req.user.role);
    if (result.error) return res.status(403).json({ error: result.error, code: result.code });
    res.json(result);
  } catch (err) {
    console.error('[GET /wellness-records]', err);
    res.status(500).json({ error: 'Failed to fetch wellness records' });
  }
});

/** GET /api/wellness-records/:appointmentId — Get specific wellness record */
router.get('/:appointmentId', authenticate, isCounsellor, param('appointmentId').isUUID(), validate, async (req, res) => {
  try {
    const result = await wellnessService.getWellnessRecord(
      req.params.appointmentId,
      req.user.id,
      req.user.role
    );
    if (result.error) {
      const code = result.code === 'ADMIN_BLOCKED' ? 403 : 403;
      return res.status(code).json({ error: result.error, code: result.code });
    }
    res.json(result);
  } catch (err) {
    console.error('[GET /wellness-records/:id]', err);
    res.status(500).json({ error: 'Failed to fetch wellness record' });
  }
});

/** POST /api/wellness-records — Create or update wellness record */
router.post('/', authenticate, isCounsellor, [
  body('appointment_id').isUUID().withMessage('Valid appointment ID required'),
  body('session_notes').optional().trim(),
  body('follow_up_needed').optional().isBoolean(),
  body('follow_up_notes').optional().trim(),
  body('mood_at_session').optional().trim(),
  body('follow_up_date').optional().isISO8601().withMessage('Valid date required'),
], validate, async (req, res) => {
  try {
    const result = await wellnessService.createOrUpdateWellnessRecord(
      req.body.appointment_id,
      req.user.id,
      {
        sessionNotes: req.body.session_notes || '',
        followUpNeeded: req.body.follow_up_needed || false,
        followUpNotes: req.body.follow_up_notes || '',
        moodAtSession: req.body.mood_at_session || null,
        followUpDate: req.body.follow_up_date || null
      }
    );
    if (result.error) return res.status(403).json({ error: result.error });
    res.status(201).json(result);
  } catch (err) {
    console.error('[POST /wellness-records]', err);
    res.status(500).json({ error: 'Failed to save wellness record' });
  }
});

/** PUT /api/wellness-records/:appointmentId — Update wellness record */
router.put('/:appointmentId', authenticate, isCounsellor, param('appointmentId').isUUID(), validate, async (req, res) => {
  try {
    const result = await wellnessService.createOrUpdateWellnessRecord(
      req.params.appointmentId,
      req.user.id,
      {
        sessionNotes: req.body.session_notes,
        followUpNeeded: req.body.follow_up_needed,
        followUpNotes: req.body.follow_up_notes,
        moodAtSession: req.body.mood_at_session || null,
        followUpDate: req.body.follow_up_date || null
      }
    );
    if (result.error) return res.status(403).json({ error: result.error });
    res.json(result);
  } catch (err) {
    console.error('[PUT /wellness-records/:id]', err);
    res.status(500).json({ error: 'Failed to update wellness record' });
  }
});

module.exports = router;
