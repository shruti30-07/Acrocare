/**
 * ACROCARE — Student Routes
 */
const router = require('express').Router();
const { body } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { isStudent } = require('../middleware/rbac');
const { query } = require('../config/db');

/** GET /api/students/profile */
router.get('/profile', authenticate, isStudent, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.name, u.email, u.created_at,
             s.id as student_profile_id, s.enrollment_no, s.department, s.year_of_study, s.phone
      FROM users u
      JOIN students s ON s.user_id = u.id
      WHERE u.id = $1
    `, [req.user.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Profile not found' });
    res.json({ profile: rows[0] });
  } catch (err) {
    console.error('[GET /students/profile]', err);
    res.status(500).json({ error: 'Failed to fetch profile' });
  }
});

/** PUT /api/students/profile */
router.put('/profile', authenticate, isStudent, [
  body('name').optional().trim().notEmpty(),
  body('phone').optional().trim(),
  body('year_of_study').optional().isInt({ min: 1, max: 6 }),
], validate, async (req, res) => {
  try {
    const { name, phone, year_of_study } = req.body;
    if (name) {
      await query('UPDATE users SET name = $1, updated_at = NOW() WHERE id = $2', [name, req.user.id]);
    }
    const { rows } = await query(`
      UPDATE students SET phone = COALESCE($1, phone), year_of_study = COALESCE($2, year_of_study), updated_at = NOW()
      WHERE user_id = $3 RETURNING *
    `, [phone, year_of_study, req.user.id]);
    res.json({ message: 'Profile updated', profile: rows[0] });
  } catch (err) {
    console.error('[PUT /students/profile]', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

/** GET /api/students/appointments — Student's own appointments */
router.get('/appointments', authenticate, isStudent, async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT a.*,
             u_c.name as counsellor_name, c.specialization
      FROM appointments a
      JOIN students s ON s.id = a.student_id
      JOIN counsellors c ON c.id = a.counsellor_id
      JOIN users u_c ON u_c.id = c.user_id
      WHERE s.user_id = $1
      ORDER BY a.scheduled_start DESC
    `, [req.user.id]);
    res.json({ appointments: rows });
  } catch (err) {
    console.error('[GET /students/appointments]', err);
    res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

module.exports = router;
