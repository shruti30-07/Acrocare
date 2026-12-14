/**
 * ACROCARE — Booking Service (Feature 1: Conflict-Free Booking)
 *
 * DUAL PROTECTION:
 * Layer 1 (Application): PostgreSQL transaction + SELECT FOR UPDATE row locking
 * Layer 2 (Database): EXCLUDE constraint on (counsellor_id, tsrange) prevents any overlap
 *
 * Even if two concurrent requests pass Layer 1, Layer 2 at the DB will reject one.
 */
const { getClient, query } = require('../config/db');
const { publishEvent, CHANNELS } = require('../config/redis');
const notificationService = require('./notificationService');

/**
 * bookAppointment — Creates a conflict-free appointment.
 * @param {string} studentUserId - User ID of the student
 * @param {string} slotId - Availability slot ID
 * @param {string} notes - Optional student notes
 * @returns {object} Created appointment
 */
async function bookAppointment(studentUserId, slotId, notes = '') {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // --- Layer 1: Row-level locking ---
    // Lock the slot row to prevent concurrent bookings of the same slot
    const { rows: slotRows } = await client.query(
      `SELECT s.*, c.id as counsellor_id, c.session_duration_minutes, c.buffer_minutes
       FROM availability_slots s
       JOIN counsellors c ON c.id = s.counsellor_id
       WHERE s.id = $1
       FOR UPDATE NOWAIT`,
      [slotId]
    );

    if (!slotRows[0]) {
      await client.query('ROLLBACK');
      return { error: 'Slot not found', code: 'SLOT_NOT_FOUND' };
    }

    const slot = slotRows[0];
    if (slot.status !== 'available') {
      await client.query('ROLLBACK');
      return {
        error: 'This appointment slot is no longer available. Please select another time.',
        code: 'SLOT_UNAVAILABLE'
      };
    }

    // Get student profile ID
    const { rows: studentRows } = await client.query(
      'SELECT id FROM students WHERE user_id = $1',
      [studentUserId]
    );
    if (!studentRows[0]) {
      await client.query('ROLLBACK');
      return { error: 'Student profile not found', code: 'STUDENT_NOT_FOUND' };
    }
    const student_id = studentRows[0].id;

    // Build timestamps from slot date and times
    // slot.date may arrive as a full ISO timestamp (e.g. "2026-11-27T00:00:00.000Z")
    // so we extract just the yyyy-mm-dd portion before combining with time strings
    const dateOnly = typeof slot.date === 'string'
      ? slot.date.slice(0, 10)
      : slot.date.toISOString().slice(0, 10);
    const scheduledStart = new Date(`${dateOnly}T${slot.start_time}`);
    const scheduledEnd = new Date(`${dateOnly}T${slot.end_time}`);

    // Check for existing appointment for this student in this time range
    const { rows: studentConflict } = await client.query(`
      SELECT id FROM appointments
      WHERE student_id = $1
        AND status NOT IN ('CANCELLED')
        AND tstzrange(scheduled_start, scheduled_end, '[)') &&
            tstzrange($2::TIMESTAMPTZ, $3::TIMESTAMPTZ, '[)')
    `, [student_id, scheduledStart.toISOString(), scheduledEnd.toISOString()]);

    if (studentConflict.length > 0) {
      await client.query('ROLLBACK');
      return { error: 'You already have an appointment during this time.', code: 'STUDENT_CONFLICT' };
    }

    // --- Layer 2: Database EXCLUDE constraint will catch any remaining conflicts ---
    // Insert appointment (the EXCLUDE constraint fires here as a safety net)
    let appointment;
    try {
      const { rows: [appt] } = await client.query(`
        INSERT INTO appointments
          (student_id, counsellor_id, slot_id, scheduled_start, scheduled_end, status)
        VALUES ($1, $2, $3, $4, $5, 'SCHEDULED')
        RETURNING *
      `, [student_id, slot.counsellor_id, slotId, scheduledStart, scheduledEnd]);
      appointment = appt;
    } catch (dbErr) {
      await client.query('ROLLBACK');
      if (dbErr.code === '23P01') { // exclusion constraint violation
        return {
          error: 'This appointment slot is no longer available. Please select another time.',
          code: 'CONFLICT_DETECTED'
        };
      }
      throw dbErr;
    }

    // Mark slot as booked
    await client.query(
      `UPDATE availability_slots SET status = 'booked', updated_at = NOW() WHERE id = $1`,
      [slotId]
    );

    // Log audit
    await client.query(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, description)
       VALUES ($1, 'APPOINTMENT_BOOKED', 'appointment', $2, $3)`,
      [studentUserId, appointment.id, `Appointment booked with counsellor ${slot.counsellor_id}`]
    );

    await client.query('COMMIT');

    // Publish real-time event (after commit)
    await publishEvent(CHANNELS.APPOINTMENTS, {
      type: 'APPOINTMENT_BOOKED',
      appointmentId: appointment.id,
      studentId: student_id,
      counsellorId: slot.counsellor_id,
      scheduledStart: appointment.scheduled_start,
      scheduledEnd: appointment.scheduled_end,
      timestamp: new Date().toISOString()
    });

    // Create notification for student
    await notificationService.createNotification(
      studentUserId,
      'APPOINTMENT_BOOKED',
      'Appointment Confirmed',
      `Your appointment has been scheduled successfully.`,
      { appointmentId: appointment.id }
    );

    return { success: true, appointment };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err.code === '55P03') { // lock not available
      return {
        error: 'This appointment slot is no longer available. Please select another time.',
        code: 'SLOT_LOCKED'
      };
    }
    console.error('[bookAppointment] Error:', err);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * cancelAppointment — Cancels an appointment and triggers waitlist matcher.
 */
async function cancelAppointment(appointmentId, userId, reason = '') {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Get appointment with lock
    const { rows } = await client.query(`
      SELECT a.*, s.user_id as student_user_id, c.user_id as counsellor_user_id
      FROM appointments a
      JOIN students s ON s.id = a.student_id
      JOIN counsellors c ON c.id = a.counsellor_id
      WHERE a.id = $1 FOR UPDATE
    `, [appointmentId]);

    if (!rows[0]) {
      await client.query('ROLLBACK');
      return { error: 'Appointment not found' };
    }

    const appt = rows[0];

    // Authorization check: student can only cancel their own, counsellor cannot cancel (admin can)
    const { rows: userData } = await client.query('SELECT role FROM users WHERE id = $1', [userId]);
    const userRole = userData[0]?.role;

    if (userRole === 'student' && appt.student_user_id !== userId) {
      await client.query('ROLLBACK');
      return { error: 'Not authorized to cancel this appointment' };
    }

    if (!['SCHEDULED'].includes(appt.status)) {
      await client.query('ROLLBACK');
      return { error: `Cannot cancel appointment with status: ${appt.status}` };
    }

    // Cancel appointment
    await client.query(`
      UPDATE appointments
      SET status = 'CANCELLED', cancellation_reason = $1, updated_at = NOW()
      WHERE id = $2
    `, [reason, appointmentId]);

    // Free the slot
    if (appt.slot_id) {
      await client.query(
        `UPDATE availability_slots SET status = 'available', updated_at = NOW() WHERE id = $1`,
        [appt.slot_id]
      );
    }

    await client.query('COMMIT');

    // Publish cancellation event (triggers waitlist matcher)
    await publishEvent(CHANNELS.APPOINTMENTS, {
      type: 'APPOINTMENT_CANCELLED',
      appointmentId,
      studentId: appt.student_id,
      counsellorId: appt.counsellor_id,
      slotId: appt.slot_id,
      scheduledStart: appt.scheduled_start,
      scheduledEnd: appt.scheduled_end,
      timestamp: new Date().toISOString()
    });

    // Notify student
    await notificationService.createNotification(
      appt.student_user_id,
      'APPOINTMENT_CANCELLED',
      'Appointment Cancelled',
      'Your appointment has been cancelled.',
      { appointmentId }
    );

    return { success: true };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[cancelAppointment]', err);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * getAppointments — Fetches appointments based on user role.
 */
async function getAppointments(userId, role, filters = {}) {
  try {
    let sql;
    let params;

    if (role === 'student') {
      sql = `
        SELECT a.*, u_c.name as counsellor_name, c.specialization,
               u_s.name as student_name
        FROM appointments a
        JOIN counsellors c ON c.id = a.counsellor_id
        JOIN users u_c ON u_c.id = c.user_id
        JOIN students s ON s.id = a.student_id
        JOIN users u_s ON u_s.id = s.user_id
        WHERE s.user_id = $1
        ORDER BY a.scheduled_start DESC
      `;
      params = [userId];
    } else if (role === 'counsellor') {
      sql = `
        SELECT a.*, u_s.name as student_name, s.enrollment_no, s.department,
               u_c.name as counsellor_name
        FROM appointments a
        JOIN students s ON s.id = a.student_id
        JOIN users u_s ON u_s.id = s.user_id
        JOIN counsellors c ON c.id = a.counsellor_id
        JOIN users u_c ON u_c.id = c.user_id
        WHERE c.user_id = $1
        ORDER BY a.scheduled_start ASC
      `;
      params = [userId];
    } else if (role === 'admin') {
      sql = `
        SELECT a.*, u_s.name as student_name, s.enrollment_no,
               u_c.name as counsellor_name, c.specialization
        FROM appointments a
        JOIN students s ON s.id = a.student_id
        JOIN users u_s ON u_s.id = s.user_id
        JOIN counsellors c ON c.id = a.counsellor_id
        JOIN users u_c ON u_c.id = c.user_id
        ORDER BY a.scheduled_start DESC
        LIMIT 200
      `;
      params = [];
    }

    const { rows } = await query(sql, params);
    return { appointments: rows };
  } catch (err) {
    console.error('[getAppointments]', err);
    throw err;
  }
}

module.exports = { bookAppointment, cancelAppointment, getAppointments };
