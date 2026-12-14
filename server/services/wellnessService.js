/**
 * ACROCARE — Wellness Records Service (Feature 6: Isolated Wellness Notes)
 *
 * PRIVACY RULES (enforced at service level, not just middleware):
 * 1. Only the counsellor who conducted the appointment can access notes.
 * 2. Admin role is explicitly BLOCKED even if they reach this service.
 * 3. Session notes are NEVER included in event payloads, logs, or general queries.
 * 4. Student role cannot read private notes.
 */
const { query, getClient } = require('../config/db');

/**
 * createOrUpdateWellnessRecord
 * @param {string} appointmentId
 * @param {string} counsellorUserId - Must be the counsellor for this appointment
 * @param {string} sessionNotes - Private notes (never logged)
 * @param {boolean} followUpNeeded
 * @param {string} followUpNotes
 */
async function createOrUpdateWellnessRecord(appointmentId, counsellorUserId, {
  sessionNotes,
  followUpNeeded = false,
  followUpNotes = '',
  moodAtSession = null,
  followUpDate = null
}) {
  // Verify the counsellor owns this appointment
  const { rows: apptRows } = await query(`
    SELECT a.id, a.counsellor_id, c.user_id as counsellor_user_id
    FROM appointments a
    JOIN counsellors c ON c.id = a.counsellor_id
    WHERE a.id = $1
  `, [appointmentId]);

  if (!apptRows[0]) {
    return { error: 'Appointment not found' };
  }
  if (apptRows[0].counsellor_user_id !== counsellorUserId) {
    return { error: 'Access denied: You are not the counsellor for this appointment' };
  }

  const counsellor_id = apptRows[0].counsellor_id;

  const { rows: [record] } = await query(`
    INSERT INTO wellness_records
      (appointment_id, counsellor_id, session_notes, follow_up_needed, follow_up_notes, mood_at_session, follow_up_date)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (appointment_id) DO UPDATE
      SET session_notes = EXCLUDED.session_notes,
          follow_up_needed = EXCLUDED.follow_up_needed,
          follow_up_notes = EXCLUDED.follow_up_notes,
          mood_at_session = EXCLUDED.mood_at_session,
          follow_up_date = EXCLUDED.follow_up_date,
          updated_at = NOW()
    RETURNING id, appointment_id, counsellor_id, follow_up_needed, mood_at_session, follow_up_date, created_at, updated_at
    -- NOTE: session_notes intentionally NOT returned to minimize exposure
  `, [appointmentId, counsellor_id, sessionNotes, followUpNeeded, followUpNotes, moodAtSession || null, followUpDate || null]);

  return { success: true, record };
}

/**
 * getWellnessRecord — Only the counsellor who owns the appointment can read it.
 * Returns full record including notes.
 */
async function getWellnessRecord(appointmentId, callerUserId, callerRole) {
  // HARD BLOCK: Admins can NEVER access wellness note content
  if (callerRole === 'admin') {
    return { error: 'Access denied: Administrators cannot access counselling notes', code: 'ADMIN_BLOCKED' };
  }

  // Students cannot read notes either
  if (callerRole === 'student') {
    return { error: 'Access denied: Students cannot access counsellor notes', code: 'STUDENT_BLOCKED' };
  }

  // Counsellor: verify they own this appointment
  const { rows: apptRows } = await query(`
    SELECT a.id, c.user_id as counsellor_user_id
    FROM appointments a
    JOIN counsellors c ON c.id = a.counsellor_id
    WHERE a.id = $1
  `, [appointmentId]);

  if (!apptRows[0]) {
    return { error: 'Appointment not found' };
  }
  if (apptRows[0].counsellor_user_id !== callerUserId) {
    return { error: 'Access denied: You are not the counsellor for this appointment' };
  }

  const { rows } = await query(`
    SELECT id, appointment_id, counsellor_id, session_notes, follow_up_needed,
           follow_up_notes, mood_at_session, follow_up_date, created_at, updated_at
    FROM wellness_records
    WHERE appointment_id = $1
  `, [appointmentId]);

  if (!rows[0]) {
    return { error: 'No wellness record found for this appointment' };
  }

  return { success: true, record: rows[0] };
}

/**
 * getCounsellorWellnessRecords — Get all wellness records for a counsellor's appointments.
 * Returns metadata + follow_up_needed but only includes notes when specifically requested.
 */
async function getCounsellorWellnessRecords(counsellorUserId, callerRole) {
  if (callerRole === 'admin') {
    return { error: 'Access denied', code: 'ADMIN_BLOCKED' };
  }

  const { rows } = await query(`
    SELECT wr.id, wr.appointment_id, wr.follow_up_needed, wr.created_at, wr.updated_at,
           a.scheduled_start, a.scheduled_end, a.status,
           u_s.name as student_name, s.enrollment_no, s.department
    FROM wellness_records wr
    JOIN appointments a ON a.id = wr.appointment_id
    JOIN counsellors c ON c.id = wr.counsellor_id
    JOIN students st ON st.id = a.student_id
    JOIN users u_s ON u_s.id = st.user_id
    JOIN users u_c ON u_c.id = c.user_id
    WHERE u_c.id = $1
    ORDER BY a.scheduled_start DESC
  `, [counsellorUserId]);

  // Note: session_notes intentionally excluded from list view
  return { success: true, records: rows };
}

module.exports = { createOrUpdateWellnessRecord, getWellnessRecord, getCounsellorWellnessRecords };
