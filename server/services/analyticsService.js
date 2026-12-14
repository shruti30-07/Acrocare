/**
 * ACROCARE — Analytics Service (Feature 5: Adaptive Per-Counsellor Buffer Time)
 *
 * Calculates buffer time using historical average overrun durations.
 * Uses STATISTICS ONLY — no machine learning or AI.
 *
 * Formula: buffer = clamp(avg(overrun_minutes) * 1.2, MIN_BUFFER, MAX_BUFFER)
 * If insufficient data: use system default.
 */
const { query } = require('../config/db');

const MIN_BUFFER = parseInt(process.env.BUFFER_MIN_MINUTES) || 5;
const MAX_BUFFER = parseInt(process.env.BUFFER_MAX_MINUTES) || 30;
const DEFAULT_BUFFER = parseInt(process.env.BUFFER_DEFAULT_MINUTES) || 10;
const HISTORY_DAYS = parseInt(process.env.BUFFER_HISTORY_DAYS) || 30;
const MIN_SAMPLE_SIZE = 3; // minimum sessions needed before using calculated buffer

/**
 * calculateBufferForCounsellor — Recalculates and stores buffer_minutes for a counsellor.
 * @param {string} counsellorId - The counsellor's profile ID
 * @returns {object} { bufferMinutes, sessionCount, avgOverrun, wasCalculated }
 */
async function calculateBufferForCounsellor(counsellorId) {
  try {
    // Get overrun history within the configured window
    const { rows } = await query(`
      SELECT overrun_minutes, actual_duration_minutes, scheduled_duration_minutes
      FROM overrun_history
      WHERE counsellor_id = $1
        AND recorded_at >= NOW() - INTERVAL '${HISTORY_DAYS} days'
      ORDER BY recorded_at DESC
    `, [counsellorId]);

    const sessionCount = rows.length;

    if (sessionCount < MIN_SAMPLE_SIZE) {
      // Not enough data — use system default
      return {
        bufferMinutes: DEFAULT_BUFFER,
        sessionCount,
        avgOverrun: null,
        wasCalculated: false,
        reason: `Insufficient data (${sessionCount} sessions, need ${MIN_SAMPLE_SIZE})`
      };
    }

    // Calculate average overrun (only for sessions that overran)
    const totalOverrun = rows.reduce((sum, r) => sum + (r.overrun_minutes || 0), 0);
    const avgOverrun = totalOverrun / sessionCount;

    // Apply buffer formula: average overrun * 1.2 safety factor, clamped to [MIN, MAX]
    const rawBuffer = Math.round(avgOverrun * 1.2);
    const bufferMinutes = Math.min(MAX_BUFFER, Math.max(MIN_BUFFER, rawBuffer));

    // Update the counsellor's buffer_minutes in the database
    await query(
      'UPDATE counsellors SET buffer_minutes = $1, updated_at = NOW() WHERE id = $2',
      [bufferMinutes, counsellorId]
    );

    return {
      bufferMinutes,
      sessionCount,
      avgOverrun: Math.round(avgOverrun * 10) / 10,
      wasCalculated: true,
      formula: `clamp(avg(${avgOverrun.toFixed(1)}) * 1.2, ${MIN_BUFFER}, ${MAX_BUFFER}) = ${bufferMinutes}`
    };
  } catch (err) {
    console.error('[calculateBufferForCounsellor]', err);
    return { bufferMinutes: DEFAULT_BUFFER, error: err.message };
  }
}

/**
 * recalculateAllBuffers — Recalculates buffer times for all counsellors.
 * Called by analytics worker or admin trigger.
 */
async function recalculateAllBuffers() {
  const { rows: counsellors } = await query('SELECT id, buffer_minutes FROM counsellors');
  const results = [];
  for (const c of counsellors) {
    const result = await calculateBufferForCounsellor(c.id);
    results.push({ counsellorId: c.id, ...result });
  }
  console.log(`[Analytics] Recalculated buffers for ${results.length} counsellors`);
  return results;
}

/**
 * getCounsellorStats — Get analytics stats for a counsellor dashboard.
 */
async function getCounsellorStats(counsellorId) {
  const { rows: overrunStats } = await query(`
    SELECT
      COUNT(*) as total_sessions,
      SUM(CASE WHEN overrun_minutes > 0 THEN 1 ELSE 0 END) as overrun_count,
      ROUND(AVG(overrun_minutes), 1) as avg_overrun_minutes,
      ROUND(AVG(actual_duration_minutes), 1) as avg_session_duration,
      MAX(overrun_minutes) as max_overrun,
      MIN(overrun_minutes) FILTER (WHERE overrun_minutes > 0) as min_overrun
    FROM overrun_history
    WHERE counsellor_id = $1
      AND recorded_at >= NOW() - INTERVAL '${HISTORY_DAYS} days'
  `, [counsellorId]);

  const { rows: monthlyOverrun } = await query(`
    SELECT
      DATE_TRUNC('week', recorded_at) as week,
      ROUND(AVG(overrun_minutes), 1) as avg_overrun,
      COUNT(*) as session_count
    FROM overrun_history
    WHERE counsellor_id = $1
      AND recorded_at >= NOW() - INTERVAL '8 weeks'
    GROUP BY DATE_TRUNC('week', recorded_at)
    ORDER BY week ASC
  `, [counsellorId]);

  return {
    summary: overrunStats[0],
    weeklyTrend: monthlyOverrun
  };
}

/**
 * getAdminAnalytics — System-wide analytics for admin dashboard.
 */
async function getAdminAnalytics() {
  const { rows: overview } = await query(`
    SELECT
      (SELECT COUNT(*) FROM users WHERE role = 'student' AND is_active = TRUE) as total_students,
      (SELECT COUNT(*) FROM users WHERE role = 'counsellor' AND is_active = TRUE) as total_counsellors,
      (SELECT COUNT(*) FROM appointments) as total_appointments,
      (SELECT COUNT(*) FROM appointments WHERE DATE(scheduled_start) = CURRENT_DATE) as today_appointments,
      (SELECT COUNT(*) FROM appointments WHERE status IN ('IN_PROGRESS', 'OVERRUN', 'ESCALATED')) as active_sessions,
      (SELECT COUNT(*) FROM appointments WHERE status = 'OVERRUN') as overrun_sessions,
      (SELECT COUNT(*) FROM appointments WHERE status = 'CANCELLED') as cancelled_appointments,
      (SELECT COUNT(*) FROM waitlist_entries WHERE status = 'WAITING') as waitlisted_students,
      (SELECT COUNT(*) FROM appointments WHERE status = 'COMPLETED') as completed_appointments
  `);

  const { rows: appointmentsByDay } = await query(`
    SELECT
      DATE(scheduled_start) as date,
      COUNT(*) as total,
      SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END) as completed,
      SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as cancelled,
      SUM(CASE WHEN status IN ('OVERRUN', 'ESCALATED') THEN 1 ELSE 0 END) as overrun
    FROM appointments
    WHERE scheduled_start >= NOW() - INTERVAL '30 days'
    GROUP BY DATE(scheduled_start)
    ORDER BY date ASC
  `);

  const { rows: counsellorPerformance } = await query(`
    SELECT
      u.name as counsellor_name, c.specialization,
      c.buffer_minutes,
      COUNT(a.id) as total_appointments,
      ROUND(AVG(oh.overrun_minutes), 1) as avg_overrun
    FROM counsellors c
    JOIN users u ON u.id = c.user_id
    LEFT JOIN appointments a ON a.counsellor_id = c.id AND a.status = 'COMPLETED'
    LEFT JOIN overrun_history oh ON oh.counsellor_id = c.id
    WHERE u.is_active = TRUE
    GROUP BY u.name, c.specialization, c.buffer_minutes, c.id
    ORDER BY total_appointments DESC
  `);

  const { rows: recentAppointments } = await query(`
    SELECT a.id, a.scheduled_start, a.status,
           u_s.name as student_name, u_c.name as counsellor_name
    FROM appointments a
    JOIN students s ON s.id = a.student_id
    JOIN users u_s ON u_s.id = s.user_id
    JOIN counsellors c ON c.id = a.counsellor_id
    JOIN users u_c ON u_c.id = c.user_id
    ORDER BY a.created_at DESC
    LIMIT 10
  `);

  return {
    overview: overview[0],
    appointmentsByDay,
    counsellorPerformance,
    recentAppointments
  };
}

module.exports = {
  calculateBufferForCounsellor,
  recalculateAllBuffers,
  getCounsellorStats,
  getAdminAnalytics
};
