/**
 * ACROCARE — Counsellor Controller
 */
const { query } = require('../config/db');

/** GET /api/counsellors — List all active counsellors */
async function listCounsellors(req, res) {
  try {
    const { rows } = await query(`
      SELECT c.id, u.name, u.email, c.specialization, c.bio, c.buffer_minutes, c.session_duration_minutes
      FROM counsellors c
      JOIN users u ON u.id = c.user_id
      WHERE u.is_active = TRUE
      ORDER BY u.name ASC
    `);
    res.json({ counsellors: rows });
  } catch (err) {
    console.error('[listCounsellors]', err);
    res.status(500).json({ error: 'Failed to fetch counsellors' });
  }
}

/** GET /api/counsellors/:id — Get a single counsellor */
async function getCounsellor(req, res) {
  try {
    const { rows } = await query(`
      SELECT c.id, u.name, u.email, c.specialization, c.bio, c.buffer_minutes, c.session_duration_minutes
      FROM counsellors c
      JOIN users u ON u.id = c.user_id
      WHERE c.id = $1 AND u.is_active = TRUE
    `, [req.params.id]);

    if (!rows[0]) return res.status(404).json({ error: 'Counsellor not found' });
    res.json({ counsellor: rows[0] });
  } catch (err) {
    console.error('[getCounsellor]', err);
    res.status(500).json({ error: 'Failed to fetch counsellor' });
  }
}

/** GET /api/counsellors/:id/availability — Get availability slots for a counsellor */
async function getCounsellorAvailability(req, res) {
  const { date, from_date, to_date } = req.query;
  try {
    // req.params.id is the counsellor profile ID (from counsellors table)
    let sql = `
      SELECT s.id, s.counsellor_id,
             s.date        AS slot_date,
             s.start_time, s.end_time, s.status,
             (s.status != 'available') AS is_booked
      FROM availability_slots s
      WHERE s.counsellor_id = $1 AND s.status = 'available'
    `;
    const params = [req.params.id];

    if (date) {
      sql += ` AND s.date = $2`;
      params.push(date);
    } else if (from_date && to_date) {
      sql += ` AND s.date BETWEEN $2 AND $3`;
      params.push(from_date, to_date);
    } else {
      sql += ` AND s.date >= CURRENT_DATE`;
    }

    sql += ` ORDER BY s.date ASC, s.start_time ASC`;
    const { rows } = await query(sql, params);
    res.json({ slots: rows });
  } catch (err) {
    console.error('[getCounsellorAvailability]', err);
    res.status(500).json({ error: 'Failed to fetch availability' });
  }
}

/** POST /api/counsellors/availability — Counsellor adds availability slot */
async function createAvailabilitySlot(req, res) {
  const { date, start_time, end_time } = req.body;
  try {
    // Get counsellor profile
    const { rows: counsellors } = await query(
      'SELECT id FROM counsellors WHERE user_id = $1',
      [req.user.id]
    );
    if (!counsellors[0]) return res.status(404).json({ error: 'Counsellor profile not found' });
    const counsellor_id = counsellors[0].id;

    // Check for overlapping slots
    const { rows: overlap } = await query(`
      SELECT id FROM availability_slots
      WHERE counsellor_id = $1 AND date = $2
        AND status NOT IN ('cancelled')
        AND (start_time, end_time) OVERLAPS ($3::TIME, $4::TIME)
    `, [counsellor_id, date, start_time, end_time]);

    if (overlap.length > 0) {
      return res.status(409).json({ error: 'This time slot overlaps with an existing slot' });
    }

    const { rows: [slot] } = await query(`
      INSERT INTO availability_slots (counsellor_id, date, start_time, end_time, status)
      VALUES ($1, $2, $3, $4, 'available')
      RETURNING *
    `, [counsellor_id, date, start_time, end_time]);

    res.status(201).json({ message: 'Availability slot created', slot });
  } catch (err) {
    console.error('[createAvailabilitySlot]', err);
    res.status(500).json({ error: 'Failed to create slot' });
  }
}

/** PUT /api/counsellors/availability/:id — Update a slot */
async function updateAvailabilitySlot(req, res) {
  const { date, start_time, end_time, status } = req.body;
  try {
    const { rows: counsellors } = await query('SELECT id FROM counsellors WHERE user_id = $1', [req.user.id]);
    if (!counsellors[0]) return res.status(404).json({ error: 'Counsellor profile not found' });

    const { rows } = await query(`
      UPDATE availability_slots
      SET date = COALESCE($1, date),
          start_time = COALESCE($2, start_time),
          end_time = COALESCE($3, end_time),
          status = COALESCE($4, status),
          updated_at = NOW()
      WHERE id = $5 AND counsellor_id = $6
      RETURNING *
    `, [date, start_time, end_time, status, req.params.id, counsellors[0].id]);

    if (!rows[0]) return res.status(404).json({ error: 'Slot not found' });
    res.json({ message: 'Slot updated', slot: rows[0] });
  } catch (err) {
    console.error('[updateAvailabilitySlot]', err);
    res.status(500).json({ error: 'Failed to update slot' });
  }
}

/** DELETE /api/counsellors/availability/:id — Remove a slot */
async function deleteAvailabilitySlot(req, res) {
  try {
    const { rows: counsellors } = await query('SELECT id FROM counsellors WHERE user_id = $1', [req.user.id]);
    if (!counsellors[0]) return res.status(404).json({ error: 'Counsellor profile not found' });

    const { rows } = await query(`
      UPDATE availability_slots SET status = 'cancelled', updated_at = NOW()
      WHERE id = $1 AND counsellor_id = $2 AND status = 'available'
      RETURNING id
    `, [req.params.id, counsellors[0].id]);

    if (!rows[0]) return res.status(404).json({ error: 'Slot not found or already booked' });
    res.json({ message: 'Slot removed' });
  } catch (err) {
    console.error('[deleteAvailabilitySlot]', err);
    res.status(500).json({ error: 'Failed to remove slot' });
  }
}

/** GET /api/counsellors/my/slots — Counsellor gets their own slots */
async function getMySlots(req, res) {
  try {
    const { rows: counsellors } = await query('SELECT id FROM counsellors WHERE user_id = $1', [req.user.id]);
    if (!counsellors[0]) return res.status(404).json({ error: 'Counsellor profile not found' });

    const { rows } = await query(`
      SELECT * FROM availability_slots WHERE counsellor_id = $1
      AND date >= CURRENT_DATE
      ORDER BY date ASC, start_time ASC
    `, [counsellors[0].id]);

    res.json({ slots: rows });
  } catch (err) {
    console.error('[getMySlots]', err);
    res.status(500).json({ error: 'Failed to fetch slots' });
  }
}

module.exports = {
  listCounsellors,
  getCounsellor,
  getCounsellorAvailability,
  createAvailabilitySlot,
  updateAvailabilitySlot,
  deleteAvailabilitySlot,
  getMySlots
};
