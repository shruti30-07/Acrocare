/**
 * ACROCARE — Appointment Routes
 */
const router = require('express').Router();
const { body, param } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { isStudent } = require('../middleware/rbac');
const bookingService = require('../services/bookingService');
const { query } = require('../config/db');

/** POST /api/appointments — Book an appointment */
router.post('/', authenticate, isStudent, [
  body('slot_id').isUUID().withMessage('Valid slot ID required'),
  body('notes').optional().trim(),
], validate, async (req, res) => {
  try {
    const result = await bookingService.bookAppointment(req.user.id, req.body.slot_id, req.body.notes);
    if (result.error) {
      const statusCode = result.code === 'SLOT_NOT_FOUND' ? 404 : 409;
      return res.status(statusCode).json({ error: result.error, code: result.code });
    }
    res.status(201).json({ message: 'Appointment booked successfully', appointment: result.appointment });
  } catch (err) {
    console.error('[POST /appointments]', err);
    res.status(500).json({ error: 'Booking failed' });
  }
});

/** GET /api/appointments — List appointments (role-filtered) */
router.get('/', authenticate, async (req, res) => {
  try {
    const result = await bookingService.getAppointments(req.user.id, req.user.role);
    res.json(result);
  } catch (err) {
    console.error('[GET /appointments]', err);
    res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

/** GET /api/appointments/:id — Get appointment details */
router.get('/:id', authenticate, param('id').isUUID(), validate, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT a.*,
             u_s.name as student_name, s.enrollment_no, s.department,
             u_c.name as counsellor_name, c.specialization, c.buffer_minutes
      FROM appointments a
      JOIN students s ON s.id = a.student_id
      JOIN users u_s ON u_s.id = s.user_id
      JOIN counsellors c ON c.id = a.counsellor_id
      JOIN users u_c ON u_c.id = c.user_id
      WHERE a.id = $1
    `, [req.params.id]);

    if (!rows[0]) return res.status(404).json({ error: 'Appointment not found' });

    // Authorization: student can only see own, counsellor can only see own
    const appt = rows[0];
    if (req.user.role === 'student') {
      const { rows: sRows } = await query('SELECT user_id FROM students WHERE id = $1', [appt.student_id]);
      if (!sRows[0] || sRows[0].user_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
      }
    } else if (req.user.role === 'counsellor') {
      const { rows: cRows } = await query('SELECT user_id FROM counsellors WHERE id = $1', [appt.counsellor_id]);
      if (!cRows[0] || cRows[0].user_id !== req.user.id) {
        return res.status(403).json({ error: 'Access denied' });
      }
    }

    res.json({ appointment: appt });
  } catch (err) {
    console.error('[GET /appointments/:id]', err);
    res.status(500).json({ error: 'Failed to fetch appointment' });
  }
});

/** PUT /api/appointments/:id/cancel — Cancel an appointment */
router.put('/:id/cancel', authenticate, [
  param('id').isUUID(),
  body('reason').optional().trim(),
], validate, async (req, res) => {
  try {
    const result = await bookingService.cancelAppointment(req.params.id, req.user.id, req.body.reason);
    if (result.error) return res.status(400).json({ error: result.error });
    res.json({ message: 'Appointment cancelled' });
  } catch (err) {
    console.error('[PUT /appointments/:id/cancel]', err);
    res.status(500).json({ error: 'Cancellation failed' });
  }
});

module.exports = router;
