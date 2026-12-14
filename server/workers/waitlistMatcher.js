/**
 * ACROCARE — Waitlist Matcher Worker (Feature 4: Automatic Waitlist Matching)
 *
 * Triggered by APPOINTMENT_CANCELLED events from Redis Pub/Sub.
 * Also runs a periodic cleanup to expire stale offers.
 *
 * Workflow:
 * 1. Slot becomes available (cancellation)
 * 2. Find eligible students in WAITING status
 * 3. Priority: explicit priority score DESC, then FIFO (created_at ASC)
 * 4. Create a time-limited offer (default: 10 minutes)
 * 5. Publish notification to student
 * 6. If accepted: book with same conflict-safe transaction
 * 7. If declined/expired: offer to next student
 */
const { query, getClient } = require('../config/db');
const { publishEvent, CHANNELS } = require('../config/redis');
const notificationService = require('../services/notificationService');

const OFFER_EXPIRY_MINUTES = parseInt(process.env.WAITLIST_OFFER_EXPIRY_MINUTES) || 10;

/**
 * triggerWaitlistMatch — Called when a slot becomes available.
 * @param {object} event - { counsellorId, slotId, scheduledStart, scheduledEnd }
 */
async function triggerWaitlistMatch(event) {
  const { counsellorId, slotId, scheduledStart, scheduledEnd } = event;
  if (!counsellorId || !scheduledStart) return;

  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Find next eligible student from waitlist
    const { rows: candidates } = await client.query(`
      SELECT we.id, we.student_id, s.user_id as student_user_id, u.name as student_name,
             we.priority, we.preferred_date, we.preferred_start, we.preferred_end
      FROM waitlist_entries we
      JOIN students s ON s.id = we.student_id
      JOIN users u ON u.id = s.user_id
      WHERE we.status = 'WAITING'
        AND (we.counsellor_id = $1 OR we.counsellor_id IS NULL)
      ORDER BY we.priority DESC, we.created_at ASC
      LIMIT 1
      FOR UPDATE OF we SKIP LOCKED
    `, [counsellorId]);

    if (!candidates[0]) {
      await client.query('ROLLBACK');
      return; // No one waiting
    }

    const candidate = candidates[0];

    // Check if there's already a pending offer for this student
    const { rows: existingOffer } = await client.query(`
      SELECT id FROM waitlist_offers
      WHERE waitlist_entry_id = $1 AND status = 'PENDING' AND expires_at > NOW()
    `, [candidate.id]);

    if (existingOffer.length > 0) {
      await client.query('ROLLBACK');
      return; // Already has a pending offer
    }

    // Create time-limited offer
    const expiresAt = new Date(Date.now() + OFFER_EXPIRY_MINUTES * 60 * 1000);
    const { rows: [offer] } = await client.query(`
      INSERT INTO waitlist_offers
        (waitlist_entry_id, slot_id, offered_start, offered_end, expires_at, status)
      VALUES ($1, $2, $3, $4, $5, 'PENDING')
      RETURNING *
    `, [candidate.id, slotId || null, scheduledStart, scheduledEnd, expiresAt]);

    // Update waitlist entry status to OFFERED
    await client.query(`
      UPDATE waitlist_entries SET status = 'OFFERED', updated_at = NOW()
      WHERE id = $1
    `, [candidate.id]);

    await client.query('COMMIT');

    console.log(`[WaitlistMatcher] Offer ${offer.id} created for student ${candidate.student_user_id}`);

    // Publish waitlist offer event
    await publishEvent(CHANNELS.WAITLIST, {
      type: 'WAITLIST_OFFER_CREATED',
      offerId: offer.id,
      waitlistEntryId: candidate.id,
      studentUserId: candidate.student_user_id,
      slotId,
      offeredStart: scheduledStart,
      offeredEnd: scheduledEnd,
      expiresAt: expiresAt.toISOString(),
      timestamp: new Date().toISOString()
    });

    // Notify student
    await notificationService.createNotification(
      candidate.student_user_id,
      'WAITLIST_OFFER',
      '🎉 Appointment Slot Available!',
      `A counselling slot is now available for you! You have ${OFFER_EXPIRY_MINUTES} minutes to accept.`,
      {
        offerId: offer.id,
        waitlistEntryId: candidate.id,
        offeredStart: scheduledStart,
        offeredEnd: scheduledEnd,
        expiresAt: expiresAt.toISOString()
      }
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[WaitlistMatcher] Error triggering match:', err);
  } finally {
    client.release();
  }
}

/**
 * acceptOffer — Student accepts a waitlist offer. Books with conflict-safe transaction.
 */
async function acceptOffer(offerId, studentUserId) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Lock the offer row
    const { rows: offerRows } = await client.query(`
      SELECT wo.*, we.student_id
      FROM waitlist_offers wo
      JOIN waitlist_entries we ON we.id = wo.waitlist_entry_id
      WHERE wo.id = $1
      FOR UPDATE
    `, [offerId]);

    if (!offerRows[0]) {
      await client.query('ROLLBACK');
      return { error: 'Offer not found' };
    }

    const offer = offerRows[0];

    if (offer.status !== 'PENDING') {
      await client.query('ROLLBACK');
      return { error: `Offer is no longer valid (status: ${offer.status})` };
    }

    if (new Date(offer.expires_at) < new Date()) {
      await client.query('ROLLBACK');
      return { error: 'This offer has expired' };
    }

    // Verify the student owns this offer
    const { rows: studentRows } = await client.query(
      'SELECT id FROM students WHERE user_id = $1',
      [studentUserId]
    );
    if (!studentRows[0] || studentRows[0].id !== offer.student_id) {
      await client.query('ROLLBACK');
      return { error: 'Not authorized' };
    }

    // Get the slot
    const { rows: slotRows } = await client.query(
      `SELECT s.*, c.id as counsellor_id FROM availability_slots s
       JOIN counsellors c ON c.id = s.counsellor_id
       WHERE s.id = $1 FOR UPDATE`,
      [offer.slot_id]
    );

    if (!slotRows[0] || slotRows[0].status !== 'available') {
      await client.query('ROLLBACK');
      // Expire this offer and try next candidate
      await expireOffer(offerId, offer.waitlist_entry_id);
      return { error: 'Slot no longer available. Looking for next option...' };
    }

    const slot = slotRows[0];

    // Create appointment
    let appointment;
    try {
      const { rows: [appt] } = await client.query(`
        INSERT INTO appointments
          (student_id, counsellor_id, slot_id, scheduled_start, scheduled_end, status)
        VALUES ($1, $2, $3, $4, $5, 'SCHEDULED')
        RETURNING *
      `, [offer.student_id, slot.counsellor_id, slot.id, offer.offered_start, offer.offered_end]);
      appointment = appt;
    } catch (dbErr) {
      await client.query('ROLLBACK');
      if (dbErr.code === '23P01') {
        return { error: 'Slot conflict detected. The slot was taken by another student.' };
      }
      throw dbErr;
    }

    // Mark slot as booked
    await client.query(
      `UPDATE availability_slots SET status = 'booked', updated_at = NOW() WHERE id = $1`,
      [slot.id]
    );

    // Update offer and waitlist entry
    await client.query(
      `UPDATE waitlist_offers SET status = 'ACCEPTED', appointment_id = $1, responded_at = NOW() WHERE id = $2`,
      [appointment.id, offerId]
    );
    await client.query(
      `UPDATE waitlist_entries SET status = 'ACCEPTED', updated_at = NOW() WHERE id = $1`,
      [offer.waitlist_entry_id]
    );

    await client.query('COMMIT');

    await publishEvent(CHANNELS.WAITLIST, {
      type: 'WAITLIST_OFFER_ACCEPTED',
      offerId,
      appointmentId: appointment.id,
      studentUserId,
      timestamp: new Date().toISOString()
    });

    await notificationService.createNotification(
      studentUserId,
      'APPOINTMENT_BOOKED',
      'Appointment Confirmed via Waitlist',
      'You have successfully accepted the offered slot. Your appointment is confirmed.',
      { appointmentId: appointment.id }
    );

    return { success: true, appointment };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[WaitlistMatcher] acceptOffer error:', err);
    throw err;
  } finally {
    client.release();
  }
}

/**
 * declineOffer — Student declines; offer next in queue.
 */
async function declineOffer(offerId, studentUserId) {
  try {
    const { rows } = await query(`
      UPDATE waitlist_offers SET status = 'DECLINED', responded_at = NOW()
      WHERE id = $1 RETURNING waitlist_entry_id, slot_id, offered_start, offered_end
    `, [offerId]);

    if (!rows[0]) return { error: 'Offer not found' };

    // Reset waitlist entry to WAITING
    await query(
      `UPDATE waitlist_entries SET status = 'WAITING', updated_at = NOW() WHERE id = $1`,
      [rows[0].waitlist_entry_id]
    );

    // Try to offer to next student
    const slotRows = await query(
      'SELECT counsellor_id FROM availability_slots WHERE id = $1',
      [rows[0].slot_id]
    );
    if (slotRows.rows[0]) {
      await triggerWaitlistMatch({
        counsellorId: slotRows.rows[0].counsellor_id,
        slotId: rows[0].slot_id,
        scheduledStart: rows[0].offered_start,
        scheduledEnd: rows[0].offered_end
      });
    }

    return { success: true };
  } catch (err) {
    console.error('[WaitlistMatcher] declineOffer error:', err);
    throw err;
  }
}

/**
 * expireOffer — Mark offer as expired and move to next candidate.
 */
async function expireOffer(offerId, waitlistEntryId) {
  await query(
    `UPDATE waitlist_offers SET status = 'EXPIRED' WHERE id = $1`,
    [offerId]
  );
  await query(
    `UPDATE waitlist_entries SET status = 'WAITING', updated_at = NOW() WHERE id = $1`,
    [waitlistEntryId]
  );
}

/**
 * expireStaleOffers — Periodic cleanup for expired offers.
 * Called every 2 minutes.
 */
async function expireStaleOffers() {
  try {
    const { rows: staleOffers } = await query(`
      SELECT wo.id, wo.waitlist_entry_id, wo.slot_id, wo.offered_start, wo.offered_end,
             s.counsellor_id
      FROM waitlist_offers wo
      LEFT JOIN availability_slots s ON s.id = wo.slot_id
      WHERE wo.status = 'PENDING' AND wo.expires_at < NOW()
    `);

    for (const offer of staleOffers) {
      await expireOffer(offer.id, offer.waitlist_entry_id);

      // Notify student their offer expired
      const { rows: entryRows } = await query(
        `SELECT we.*, s.user_id as student_user_id
         FROM waitlist_entries we
         JOIN students s ON s.id = we.student_id
         WHERE we.id = $1`,
        [offer.waitlist_entry_id]
      );

      if (entryRows[0]) {
        await notificationService.createNotification(
          entryRows[0].student_user_id,
          'WAITLIST_OFFER_EXPIRED',
          'Offer Expired',
          'Your waitlist slot offer has expired. You remain on the waitlist.',
          { offerId: offer.id }
        );
      }

      // Offer to next student
      if (offer.counsellor_id) {
        await triggerWaitlistMatch({
          counsellorId: offer.counsellor_id,
          slotId: offer.slot_id,
          scheduledStart: offer.offered_start,
          scheduledEnd: offer.offered_end
        });
      }

      console.log(`[WaitlistMatcher] Expired offer ${offer.id}`);
    }
  } catch (err) {
    console.error('[WaitlistMatcher] expireStaleOffers error:', err);
  }
}

let cleanupInterval = null;

function startWaitlistMatcher() {
  if (cleanupInterval) clearInterval(cleanupInterval);
  cleanupInterval = setInterval(expireStaleOffers, 2 * 60 * 1000); // every 2 minutes
  expireStaleOffers(); // run immediately
  console.log('[WaitlistMatcher] Started — cleaning stale offers every 2 minutes');
}

function stopWaitlistMatcher() {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
    console.log('[WaitlistMatcher] Stopped');
  }
}

module.exports = {
  triggerWaitlistMatch,
  acceptOffer,
  declineOffer,
  expireStaleOffers,
  startWaitlistMatcher,
  stopWaitlistMatcher
};
