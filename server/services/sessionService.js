/**
 * ACROCARE — Session Service (Feature 2: Session Management)
 * Handles start/end of counselling sessions.
 */
const { getClient, query } = require('../config/db');
const { publishEvent, CHANNELS } = require('../config/redis');
const notificationService = require('./notificationService');

/**
 * startSession — Counsellor starts a session.
 */
async function startSession(appointmentId, counsellorUserId) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Lock appointment row
    const { rows } = await client.query(`
      SELECT a.*, c.user_id as counsellor_user_id, s.user_id as student_user_id,
             u_s.name as student_name
      FROM appointments a
      JOIN counsellors c ON c.id = a.counsellor_id
      JOIN students s ON s.id = a.student_id
      JOIN users u_s ON u_s.id = s.user_id
      WHERE a.id = $1 FOR UPDATE
    `, [appointmentId]);

    if (!rows[0]) {
      await client.query('ROLLBACK');
      return { error: 'Appointment not found' };
    }

    const appt = rows[0];

    // Authorization
    if (appt.counsellor_user_id !== counsellorUserId) {
      await client.query('ROLLBACK');
      return { error: 'Not authorized to start this session' };
    }

    if (appt.status !== 'SCHEDULED') {
      await client.query('ROLLBACK');
      return { error: `Cannot start session with status: ${appt.status}` };
    }

    const actualStart = new Date();
    const { rows: [updated] } = await client.query(`
      UPDATE appointments
      SET status = 'IN_PROGRESS', actual_start = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `, [actualStart, appointmentId]);

    await client.query('COMMIT');

    // Publish session started event
    await publishEvent(CHANNELS.SESSIONS, {
      type: 'SESSION_STARTED',
      appointmentId,
      counsellorId: appt.counsellor_id,
      studentId: appt.student_id,
      studentUserId: appt.student_user_id,
      actualStart: actualStart.toISOString(),
      scheduledEnd: appt.scheduled_end,
      timestamp: new Date().toISOString()
    });

    // Notify student
    await notificationService.createNotification(
      appt.student_user_id,
      'SESSION_STARTED',
      'Your Session Has Started',
      `Your counselling session has begun.`,
      { appointmentId }
    );

    return { success: true, appointment: updated };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[startSession]', err);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * endSession — Counsellor ends a session.
 */
async function endSession(appointmentId, counsellorUserId) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(`
      SELECT a.*, c.user_id as counsellor_user_id, s.user_id as student_user_id
      FROM appointments a
      JOIN counsellors c ON c.id = a.counsellor_id
      JOIN students s ON s.id = a.student_id
      WHERE a.id = $1 FOR UPDATE
    `, [appointmentId]);

    if (!rows[0]) {
      await client.query('ROLLBACK');
      return { error: 'Appointment not found' };
    }

    const appt = rows[0];

    if (appt.counsellor_user_id !== counsellorUserId) {
      await client.query('ROLLBACK');
      return { error: 'Not authorized' };
    }

    if (!['IN_PROGRESS', 'OVERRUN', 'ESCALATED'].includes(appt.status)) {
      await client.query('ROLLBACK');
      return { error: `Cannot end session with status: ${appt.status}` };
    }

    const actualEnd = new Date();
    const scheduledDurationMin = Math.round(
      (new Date(appt.scheduled_end) - new Date(appt.scheduled_start)) / 60000
    );
    const actualDurationMin = Math.round(
      (actualEnd - new Date(appt.actual_start)) / 60000
    );

    const { rows: [updated] } = await client.query(`
      UPDATE appointments
      SET status = 'COMPLETED', actual_end = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `, [actualEnd, appointmentId]);

    // Record overrun history for analytics
    await client.query(`
      INSERT INTO overrun_history (appointment_id, counsellor_id, scheduled_duration_minutes, actual_duration_minutes)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT DO NOTHING
    `, [appointmentId, appt.counsellor_id, scheduledDurationMin, actualDurationMin]);

    await client.query('COMMIT');

    // Publish session ended
    await publishEvent(CHANNELS.SESSIONS, {
      type: 'SESSION_ENDED',
      appointmentId,
      counsellorId: appt.counsellor_id,
      studentId: appt.student_id,
      studentUserId: appt.student_user_id,
      actualEnd: actualEnd.toISOString(),
      overrunMinutes: Math.max(0, actualDurationMin - scheduledDurationMin),
      timestamp: new Date().toISOString()
    });

    // Notify student
    await notificationService.createNotification(
      appt.student_user_id,
      'SESSION_COMPLETED',
      'Session Completed',
      'Your counselling session has ended.',
      { appointmentId }
    );

    return { success: true, appointment: updated, actualDurationMin, scheduledDurationMin };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[endSession]', err);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * getActiveSessions — Get all currently active sessions (admin/counsellor use).
 */
async function getActiveSessions() {
  const { rows } = await query(`
    SELECT a.*, u_s.name as student_name, u_c.name as counsellor_name, c.specialization
    FROM appointments a
    JOIN students s ON s.id = a.student_id
    JOIN users u_s ON u_s.id = s.user_id
    JOIN counsellors c ON c.id = a.counsellor_id
    JOIN users u_c ON u_c.id = c.user_id
    WHERE a.status IN ('IN_PROGRESS', 'OVERRUN', 'ESCALATED')
    ORDER BY a.actual_start ASC
  `);
  return rows;
}

module.exports = { startSession, endSession, getActiveSessions };
