/**
 * ACROCARE — Overrun Detector Worker (Feature 2: Real-Time Overrun Detection)
 *
 * Runs every OVERRUN_CHECK_INTERVAL_MS milliseconds.
 * Detects sessions that have passed their scheduled end time.
 * Transitions: IN_PROGRESS → OVERRUN → ESCALATED
 *
 * Idempotent: uses status checks to avoid duplicate transitions.
 * Restart-safe: immediately resumes monitoring active sessions on startup.
 */
const { query, getClient } = require('../config/db');
const { publishEvent, CHANNELS } = require('../config/redis');
const notificationService = require('../services/notificationService');

const CHECK_INTERVAL_MS = parseInt(process.env.OVERRUN_CHECK_INTERVAL_MS) || 30000;
const ESCALATION_THRESHOLD_MIN = parseInt(process.env.ESCALATION_THRESHOLD_MINUTES) || 15;

let detectorInterval = null;
let isRunning = false;

/**
 * checkForOverruns — Core detection logic.
 * Called on each interval tick.
 */
async function checkForOverruns() {
  if (isRunning) return; // Prevent concurrent runs
  isRunning = true;

  try {
    const now = new Date();

    // --- STEP 1: Detect IN_PROGRESS sessions that have passed scheduled_end ---
    const { rows: overdueSessions } = await query(`
      SELECT a.id, a.counsellor_id, a.student_id, a.scheduled_end, a.actual_start,
             a.status,
             c.user_id as counsellor_user_id,
             st.user_id as student_user_id,
             u_c.name as counsellor_name,
             u_s.name as student_name
      FROM appointments a
      JOIN counsellors c ON c.id = a.counsellor_id
      JOIN students st ON st.id = a.student_id
      JOIN users u_c ON u_c.id = c.user_id
      JOIN users u_s ON u_s.id = st.user_id
      WHERE a.status = 'IN_PROGRESS'
        AND a.scheduled_end < $1
    `, [now]);

    for (const session of overdueSessions) {
      const overrunMinutes = Math.round(
        (now - new Date(session.scheduled_end)) / 60000
      );

      // Transition to OVERRUN
      await query(`
        UPDATE appointments SET status = 'OVERRUN', updated_at = NOW()
        WHERE id = $1 AND status = 'IN_PROGRESS'
      `, [session.id]);

      console.log(`[OverrunDetector] Session ${session.id} → OVERRUN (${overrunMinutes}min over)`);

      // Publish overrun event
      await publishEvent(CHANNELS.OVERRUN, {
        type: 'SESSION_OVERRUN',
        appointmentId: session.id,
        counsellorId: session.counsellor_id,
        studentId: session.student_id,
        counsellorUserId: session.counsellor_user_id,
        studentUserId: session.student_user_id,
        overrunMinutes,
        scheduledEnd: session.scheduled_end,
        estimatedRevisedStart: calculateRevisedStart(session, overrunMinutes),
        timestamp: now.toISOString()
      });

      // Notify student
      await notificationService.createNotification(
        session.student_user_id,
        'SESSION_OVERRUN',
        'Session Running Over Time',
        `Your counsellor's session is running ${overrunMinutes} minute(s) over schedule. ` +
        `Your estimated start time has been revised.`,
        { appointmentId: session.id, overrunMinutes }
      );

      // Notify counsellor
      await notificationService.createNotification(
        session.counsellor_user_id,
        'SESSION_OVERRUN_ALERT',
        '⚠️ Session Overrun Alert',
        `Your session has exceeded its scheduled end time by ${overrunMinutes} minute(s).`,
        { appointmentId: session.id, overrunMinutes }
      );
    }

    // --- STEP 2: Detect OVERRUN sessions that have passed the escalation threshold ---
    const escalationCutoff = new Date(now - ESCALATION_THRESHOLD_MIN * 60 * 1000);
    const { rows: escalatingSessions } = await query(`
      SELECT a.id, a.counsellor_id, a.student_id, a.scheduled_end,
             c.user_id as counsellor_user_id,
             st.user_id as student_user_id
      FROM appointments a
      JOIN counsellors c ON c.id = a.counsellor_id
      JOIN students st ON st.id = a.student_id
      WHERE a.status = 'OVERRUN'
        AND a.scheduled_end < $1
    `, [escalationCutoff]);

    for (const session of escalatingSessions) {
      const overrunMinutes = Math.round(
        (now - new Date(session.scheduled_end)) / 60000
      );

      await query(`
        UPDATE appointments SET status = 'ESCALATED', updated_at = NOW()
        WHERE id = $1 AND status = 'OVERRUN'
      `, [session.id]);

      console.log(`[OverrunDetector] Session ${session.id} → ESCALATED (${overrunMinutes}min over)`);

      await publishEvent(CHANNELS.OVERRUN, {
        type: 'SESSION_ESCALATED',
        appointmentId: session.id,
        counsellorId: session.counsellor_id,
        studentUserId: session.student_user_id,
        counsellorUserId: session.counsellor_user_id,
        overrunMinutes,
        escalationThreshold: ESCALATION_THRESHOLD_MIN,
        timestamp: now.toISOString()
      });

      // Notify student — rescheduling offer
      await notificationService.createNotification(
        session.student_user_id,
        'SESSION_ESCALATED',
        '🔴 Significant Delay — Rescheduling Available',
        `The session delay has exceeded ${ESCALATION_THRESHOLD_MIN} minutes. ` +
        `You may want to consider rescheduling your appointment.`,
        { appointmentId: session.id, overrunMinutes }
      );

      // Notify counsellor
      await notificationService.createNotification(
        session.counsellor_user_id,
        'SESSION_ESCALATED_ALERT',
        '🔴 Escalation Alert',
        `Your session has been escalated — it is now ${overrunMinutes} minutes over schedule.`,
        { appointmentId: session.id, overrunMinutes }
      );
    }

  } catch (err) {
    console.error('[OverrunDetector] Error during check:', err);
  } finally {
    isRunning = false;
  }
}

/**
 * calculateRevisedStart — Estimates the revised start time for the next waiting student.
 */
function calculateRevisedStart(session, overrunMinutes) {
  const revisedEnd = new Date(new Date(session.scheduled_end).getTime() + overrunMinutes * 60000);
  return revisedEnd.toISOString();
}

/**
 * startOverrunDetector — Starts the background worker.
 */
function startOverrunDetector() {
  if (detectorInterval) {
    clearInterval(detectorInterval);
  }

  console.log(
    `[OverrunDetector] Starting — checking every ${CHECK_INTERVAL_MS / 1000}s, ` +
    `escalation threshold: ${ESCALATION_THRESHOLD_MIN}min`
  );

  // Run immediately on start (restart-safe — resumes monitoring existing sessions)
  checkForOverruns();

  detectorInterval = setInterval(checkForOverruns, CHECK_INTERVAL_MS);
  return detectorInterval;
}

/**
 * stopOverrunDetector — Stops the background worker gracefully.
 */
function stopOverrunDetector() {
  if (detectorInterval) {
    clearInterval(detectorInterval);
    detectorInterval = null;
    console.log('[OverrunDetector] Stopped');
  }
}

module.exports = { startOverrunDetector, stopOverrunDetector, checkForOverruns };
