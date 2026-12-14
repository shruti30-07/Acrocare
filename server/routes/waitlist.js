/**
 * ACROCARE — Waitlist Routes
 */
const router = require('express').Router();
const { body, param } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { isStudent } = require('../middleware/rbac');
const { query } = require('../config/db');
const waitlistMatcher = require('../workers/waitlistMatcher');
const notificationService = require('../services/notificationService');

/** GET /api/waitlist/my — Student's own waitlist entries */
router.get('/my', authenticate, isStudent, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT we.*,
             u.name as counsellor_name, c.specialization,
             wo.id as offer_id, wo.offered_start, wo.offered_end, wo.expires_at, wo.status as offer_status
      FROM waitlist_entries we
      JOIN students s ON s.id = we.student_id
      LEFT JOIN counsellors c ON c.id = we.counsellor_id
      LEFT JOIN users u ON u.id = c.user_id
      LEFT JOIN waitlist_offers wo ON wo.waitlist_entry_id = we.id AND wo.status = 'PENDING'
      WHERE s.user_id = $1 AND we.status IN ('WAITING', 'OFFERED')
      ORDER BY we.created_at DESC
    `, [req.user.id]);
    res.json({ entries: rows });
  } catch (err) {
    console.error('[GET /waitlist/my]', err);
    res.status(500).json({ error: 'Failed to fetch waitlist entries' });
  }
});

/** GET /api/waitlist/offers/my — Student's pending slot offers */
router.get('/offers/my', authenticate, isStudent, async (req, res) => {
  try {
    const { rows: studentRows } = await query('SELECT id FROM students WHERE user_id = $1', [req.user.id]);
    if (!studentRows[0]) return res.json({ offers: [] });

    const { rows } = await query(`
      SELECT wo.*, we.notes as waitlist_notes,
             u.name as counsellor_name, c.specialization
      FROM waitlist_offers wo
      JOIN waitlist_entries we ON we.id = wo.waitlist_entry_id
      LEFT JOIN counsellors c ON c.id = we.counsellor_id
      LEFT JOIN users u ON u.id = c.user_id
      WHERE we.student_id = $1 AND wo.status = 'PENDING' AND wo.expires_at > NOW()
      ORDER BY wo.created_at DESC
    `, [studentRows[0].id]);
    res.json({ offers: rows });
  } catch (err) {
    console.error('[GET /waitlist/offers/my]', err);
    res.status(500).json({ error: 'Failed to fetch offers' });
  }
});

/** POST /api/waitlist — Student joins waitlist */
router.post('/', authenticate, isStudent, [

  body('counsellor_id').optional().isUUID(),
  body('preferred_date').optional().isDate(),
  body('preferred_start').optional().matches(/^\d{2}:\d{2}$/),
  body('preferred_end').optional().matches(/^\d{2}:\d{2}$/),
  body('notes').optional().trim(),
], validate, async (req, res) => {
  try {
    const { rows: studentRows } = await query('SELECT id FROM students WHERE user_id = $1', [req.user.id]);
    if (!studentRows[0]) return res.status(404).json({ error: 'Student profile not found' });

    // Check not already on waitlist for same counsellor
    const { rows: existing } = await query(`
      SELECT id FROM waitlist_entries
      WHERE student_id = $1
        AND status IN ('WAITING', 'OFFERED')
        AND (counsellor_id = $2 OR ($2 IS NULL AND counsellor_id IS NULL))
    `, [studentRows[0].id, req.body.counsellor_id || null]);

    if (existing.length > 0) {
      return res.status(409).json({ error: 'You are already on the waitlist for this counsellor' });
    }

    const { rows: [entry] } = await query(`
      INSERT INTO waitlist_entries
        (student_id, counsellor_id, preferred_date, preferred_start, preferred_end, notes)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `, [
      studentRows[0].id,
      req.body.counsellor_id || null,
      req.body.preferred_date || null,
      req.body.preferred_start || null,
      req.body.preferred_end || null,
      req.body.notes || null
    ]);

    res.status(201).json({ message: 'Added to waitlist', entry });
  } catch (err) {
    console.error('[POST /waitlist]', err);
    res.status(500).json({ error: 'Failed to join waitlist' });
  }
});

/** GET /api/waitlist — Get waitlist entries */
router.get('/', authenticate, async (req, res) => {
  try {
    let sql;
    let params;

    if (req.user.role === 'student') {
      sql = `
        SELECT we.*, u.name as counsellor_name, c.specialization,
               wo.id as offer_id, wo.offered_start, wo.offered_end, wo.expires_at, wo.status as offer_status
        FROM waitlist_entries we
        JOIN students s ON s.id = we.student_id
        LEFT JOIN counsellors c ON c.id = we.counsellor_id
        LEFT JOIN users u ON u.id = c.user_id
        LEFT JOIN waitlist_offers wo ON wo.waitlist_entry_id = we.id AND wo.status = 'PENDING'
        WHERE s.user_id = $1
        ORDER BY we.created_at DESC
      `;
      params = [req.user.id];
    } else {
      // Admin / Counsellor: see all
      sql = `
        SELECT we.*, u_s.name as student_name, s.enrollment_no, s.department,
               u_c.name as counsellor_name
        FROM waitlist_entries we
        JOIN students s ON s.id = we.student_id
        JOIN users u_s ON u_s.id = s.user_id
        LEFT JOIN counsellors c ON c.id = we.counsellor_id
        LEFT JOIN users u_c ON u_c.id = c.user_id
        WHERE we.status IN ('WAITING', 'OFFERED')
        ORDER BY we.priority DESC, we.created_at ASC
        LIMIT 100
      `;
      params = [];
    }

    const { rows } = await query(sql, params);
    res.json({ entries: rows });
  } catch (err) {
    console.error('[GET /waitlist]', err);
    res.status(500).json({ error: 'Failed to fetch waitlist' });
  }
});

/** DELETE /api/waitlist/:id — Remove from waitlist */
router.delete('/:id', authenticate, isStudent, param('id').isUUID(), validate, async (req, res) => {
  try {
    const { rows: studentRows } = await query('SELECT id FROM students WHERE user_id = $1', [req.user.id]);
    const { rows } = await query(`
      UPDATE waitlist_entries SET status = 'REMOVED', updated_at = NOW()
      WHERE id = $1 AND student_id = $2 AND status IN ('WAITING', 'OFFERED')
      RETURNING id
    `, [req.params.id, studentRows[0]?.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Waitlist entry not found' });
    res.json({ message: 'Removed from waitlist' });
  } catch (err) {
    console.error('[DELETE /waitlist/:id]', err);
    res.status(500).json({ error: 'Failed to remove from waitlist' });
  }
});

/** POST /api/waitlist/:id/accept — Accept a waitlist offer */
router.post('/:id/accept', authenticate, isStudent, param('id').isUUID(), validate, async (req, res) => {
  try {
    const result = await waitlistMatcher.acceptOffer(req.params.id, req.user.id);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json({ message: 'Offer accepted — appointment confirmed', appointment: result.appointment });
  } catch (err) {
    console.error('[POST /waitlist/:id/accept]', err);
    res.status(500).json({ error: 'Failed to accept offer' });
  }
});

/** POST /api/waitlist/:id/decline — Decline a waitlist offer */
router.post('/:id/decline', authenticate, isStudent, param('id').isUUID(), validate, async (req, res) => {
  try {
    const result = await waitlistMatcher.declineOffer(req.params.id, req.user.id);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json({ message: 'Offer declined. You remain on the waitlist.' });
  } catch (err) {
    console.error('[POST /waitlist/:id/decline]', err);
    res.status(500).json({ error: 'Failed to decline offer' });
  }
});

module.exports = router;
