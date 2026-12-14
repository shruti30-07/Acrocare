/**
 * ACROCARE — Admin Routes
 * IMPORTANT: Never expose wellness record content via admin routes.
 */
const router = require('express').Router();
const { body, param } = require('express-validator');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { isAdmin } = require('../middleware/rbac');
const { query } = require('../config/db');
const bcrypt = require('bcryptjs');
const analyticsService = require('../services/analyticsService');

// All admin routes require authentication + admin role
router.use(authenticate, isAdmin);

/** GET /api/admin/dashboard — System overview stats for dashboard */
router.get('/dashboard', async (req, res) => {
  try {
    const analytics = await analyticsService.getAdminAnalytics();
    const ov = analytics.overview;
    // Flatten into dashboard-expected shape
    const totalUsers = parseInt(ov.total_students || 0) + parseInt(ov.total_counsellors || 0) + 1; // +1 for admin(s)
    res.json({
      // Flat summary fields expected by AdminDashboard
      totalUsers,
      totalStudents: parseInt(ov.total_students || 0),
      totalCounsellors: parseInt(ov.total_counsellors || 0),
      totalAppointments: parseInt(ov.total_appointments || 0),
      todayAppointments: parseInt(ov.today_appointments || 0),
      activeSessions: parseInt(ov.active_sessions || 0),
      activeOverruns: parseInt(ov.overrun_sessions || 0),
      cancelledAppointments: parseInt(ov.cancelled_appointments || 0),
      waitlistedStudents: parseInt(ov.waitlisted_students || 0),
      completedAppointments: parseInt(ov.completed_appointments || 0),
      // Chart data
      appointmentsByDay: (analytics.appointmentsByDay || []).map(r => ({
        date: r.date, count: parseInt(r.total || 0),
        completed: parseInt(r.completed || 0), cancelled: parseInt(r.cancelled || 0)
      })),
      counsellorLoad: (analytics.counsellorPerformance || []).map(r => ({
        name: r.counsellor_name, sessions: parseInt(r.total_appointments || 0),
        avgOverrun: parseFloat(r.avg_overrun || 0)
      })),
      statusBreakdown: [
        { status: 'Completed', count: parseInt(ov.completed_appointments || 0) },
        { status: 'Cancelled', count: parseInt(ov.cancelled_appointments || 0) },
        { status: 'Active', count: parseInt(ov.active_sessions || 0) },
        { status: 'Overrun', count: parseInt(ov.overrun_sessions || 0) },
      ],
      recentAppointments: analytics.recentAppointments || [],
    });
  } catch (err) {
    console.error('[GET /admin/dashboard]', err);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
});

/** GET /api/admin/users — List ALL users (students + counsellors + admins) */
router.get('/users', async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.name, u.email, u.role, u.is_active, u.created_at
      FROM users u
      ORDER BY u.role ASC, u.name ASC
    `);
    res.json({ users: rows });
  } catch (err) {
    console.error('[GET /admin/users]', err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

/** PUT /api/admin/users/:id — Update user role and/or active status */
router.put('/users/:id', param('id').isUUID(), validate, async (req, res) => {
  const { role, is_active } = req.body;
  try {
    const setClauses = [];
    const params = [];
    if (role !== undefined) {
      params.push(role);
      setClauses.push(`role = $${params.length}`);
    }
    if (is_active !== undefined) {
      params.push(is_active);
      setClauses.push(`is_active = $${params.length}`);
    }
    if (setClauses.length === 0) return res.status(400).json({ error: 'No fields to update' });
    params.push(req.params.id);
    const { rows } = await query(
      `UPDATE users SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = $${params.length} RETURNING id, name, email, role, is_active`,
      params
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json({ user: rows[0] });
  } catch (err) {
    console.error('[PUT /admin/users/:id]', err);
    res.status(500).json({ error: 'Failed to update user' });
  }
});

/** PUT /api/admin/users/:id/toggle — Toggle user active status */
router.put('/users/:id/toggle', param('id').isUUID(), validate, async (req, res) => {
  try {
    const { rows } = await query(
      `UPDATE users SET is_active = NOT is_active, updated_at = NOW() WHERE id = $1 AND role != 'admin' RETURNING id, name, is_active`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found or cannot modify admin' });
    res.json({ user: rows[0] });
  } catch (err) {
    console.error('[PUT /admin/users/:id/toggle]', err);
    res.status(500).json({ error: 'Failed to toggle user status' });
  }
});

/** GET /api/admin/students — List all students */
router.get('/students', async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.name, u.email, u.is_active, u.created_at,
             s.enrollment_no, s.department, s.year_of_study,
             COUNT(a.id) as total_appointments
      FROM users u
      JOIN students s ON s.user_id = u.id
      LEFT JOIN appointments a ON a.student_id = s.id
      WHERE u.role = 'student'
      GROUP BY u.id, s.id
      ORDER BY u.name ASC
    `);
    res.json({ students: rows });
  } catch (err) {
    console.error('[GET /admin/students]', err);
    res.status(500).json({ error: 'Failed to fetch students' });
  }
});

/** PUT /api/admin/students/:id/toggle — Activate/deactivate student */
router.put('/students/:id/toggle', param('id').isUUID(), validate, async (req, res) => {
  try {
    const { rows } = await query(`
      UPDATE users SET is_active = NOT is_active, updated_at = NOW()
      WHERE id = $1 AND role = 'student'
      RETURNING id, name, is_active
    `, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Student not found' });
    res.json({ student: rows[0] });
  } catch (err) {
    console.error('[PUT /admin/students/:id/toggle]', err);
    res.status(500).json({ error: 'Failed to toggle student status' });
  }
});

/** GET /api/admin/counsellors — List all counsellors */
router.get('/counsellors', async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT u.id, u.name, u.email, u.is_active, u.created_at,
             c.id as counsellor_id, c.specialization, c.bio, c.buffer_minutes,
             c.session_duration_minutes,
             COUNT(a.id) as total_appointments,
             COUNT(CASE WHEN a.status = 'COMPLETED' THEN 1 END) as completed_sessions
      FROM users u
      JOIN counsellors c ON c.user_id = u.id
      LEFT JOIN appointments a ON a.counsellor_id = c.id
      WHERE u.role = 'counsellor'
      GROUP BY u.id, c.id
      ORDER BY u.name ASC
    `);
    res.json({ counsellors: rows });
  } catch (err) {
    console.error('[GET /admin/counsellors]', err);
    res.status(500).json({ error: 'Failed to fetch counsellors' });
  }
});

/** POST /api/admin/counsellors — Create a counsellor account */
router.post('/counsellors', [
  body('name').trim().notEmpty(),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('specialization').trim().notEmpty(),
  body('bio').optional().trim(),
], validate, async (req, res) => {
  const { name, email, password, specialization, bio } = req.body;
  const client = (await require('../config/db').getClient());
  try {
    await client.query('BEGIN');
    const { rows: existing } = await client.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Email already in use' });
    }

    const password_hash = await bcrypt.hash(password, 12);
    const { rows: [user] } = await client.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'counsellor') RETURNING id, name, email, role`,
      [name, email, password_hash]
    );
    const { rows: [counsellor] } = await client.query(
      `INSERT INTO counsellors (user_id, specialization, bio) VALUES ($1, $2, $3) RETURNING *`,
      [user.id, specialization, bio || '']
    );

    await client.query('COMMIT');
    res.status(201).json({ message: 'Counsellor created', user, counsellor });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[POST /admin/counsellors]', err);
    res.status(500).json({ error: 'Failed to create counsellor' });
  } finally {
    client.release();
  }
});

/** PUT /api/admin/counsellors/:id — Update counsellor */
router.put('/counsellors/:id', param('id').isUUID(), validate, async (req, res) => {
  const { specialization, bio, buffer_minutes, is_active } = req.body;
  try {
    if (is_active !== undefined) {
      await query('UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2', [is_active, req.params.id]);
    }
    const { rows } = await query(`
      UPDATE counsellors
      SET specialization = COALESCE($1, specialization),
          bio = COALESCE($2, bio),
          buffer_minutes = COALESCE($3, buffer_minutes),
          updated_at = NOW()
      WHERE user_id = $4
      RETURNING *
    `, [specialization, bio, buffer_minutes, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Counsellor not found' });
    res.json({ counsellor: rows[0] });
  } catch (err) {
    console.error('[PUT /admin/counsellors/:id]', err);
    res.status(500).json({ error: 'Failed to update counsellor' });
  }
});

/** GET /api/admin/appointments — List all appointments (metadata only, NO wellness notes) */
router.get('/appointments', async (req, res) => {
  try {
    const { status, date } = req.query;
    let sql = `
      SELECT a.id, a.scheduled_start, a.scheduled_end, a.actual_start, a.actual_end,
             a.status, a.created_at,
             u_s.name as student_name, s.enrollment_no, s.department,
             u_c.name as counsellor_name, c.specialization
             -- NOTE: wellness records intentionally excluded from this query
      FROM appointments a
      JOIN students s ON s.id = a.student_id
      JOIN users u_s ON u_s.id = s.user_id
      JOIN counsellors c ON c.id = a.counsellor_id
      JOIN users u_c ON u_c.id = c.user_id
      WHERE 1=1
    `;
    const params = [];
    if (status) {
      params.push(status);
      sql += ` AND a.status = $${params.length}`;
    }
    if (date) {
      params.push(date);
      sql += ` AND DATE(a.scheduled_start) = $${params.length}`;
    }
    sql += ` ORDER BY a.scheduled_start DESC LIMIT 500`;

    const { rows } = await query(sql, params);
    res.json({ appointments: rows });
  } catch (err) {
    console.error('[GET /admin/appointments]', err);
    res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

/** GET /api/admin/analytics — Detailed analytics */
router.get('/analytics', async (req, res) => {
  try {
    const analytics = await analyticsService.getAdminAnalytics();
    res.json(analytics);
  } catch (err) {
    console.error('[GET /admin/analytics]', err);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

/** POST /api/admin/analytics/recalculate-buffers — Trigger buffer recalculation */
router.post('/analytics/recalculate-buffers', async (req, res) => {
  try {
    const results = await analyticsService.recalculateAllBuffers();
    res.json({ message: 'Buffer recalculation complete', results });
  } catch (err) {
    console.error('[POST /admin/analytics/recalculate-buffers]', err);
    res.status(500).json({ error: 'Failed to recalculate buffers' });
  }
});

/** GET /api/admin/activity — Recent audit logs */
router.get('/activity', async (req, res) => {
  try {
    const { rows } = await query(`
      SELECT al.*, u.name as user_name, u.role as user_role
      FROM audit_logs al
      LEFT JOIN users u ON u.id = al.user_id
      ORDER BY al.created_at DESC
      LIMIT 100
    `);
    res.json({ logs: rows });
  } catch (err) {
    console.error('[GET /admin/activity]', err);
    res.status(500).json({ error: 'Failed to fetch activity logs' });
  }
});

module.exports = router;
