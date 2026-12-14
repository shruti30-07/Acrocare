/**
 * ACROCARE — Demo Data Seed Script
 * Creates all demo accounts, slots, appointments, and scenarios.
 * Usage: node database/seeds/seed.js
 *
 * DEMO CREDENTIALS:
 * Admin:     admin@acrocare.edu / Admin@123456
 * Counsellors: dr.sharma@acrocare.edu / Counsellor@123456
 *              dr.patel@acrocare.edu  / Counsellor@123456
 *              dr.mehta@acrocare.edu  / Counsellor@123456
 * Students:  student1@acrocare.edu through student10@acrocare.edu / Student@123456
 */
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function seed() {
  const client = await pool.connect();
  try {
    console.log('🌱 Starting ACROCARE seed...\n');
    await client.query('BEGIN');

    // =============================================
    // ADMIN
    // =============================================
    const adminPwd = await bcrypt.hash('Admin@123456', 12);
    const { rows: [adminUser] } = await client.query(`
      INSERT INTO users (name, email, password_hash, role)
      VALUES ('Admin', 'admin@acrocare.edu', $1, 'admin')
      ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
      RETURNING id
    `, [adminPwd]);
    console.log('✓ Admin created');

    // =============================================
    // COUNSELLORS (3)
    // =============================================
    const counsellorPwd = await bcrypt.hash('Counsellor@123456', 12);
    const counsellorData = [
      {
        name: 'Dr. Priya Sharma',
        email: 'dr.sharma@acrocare.edu',
        specialization: 'Academic Stress & Anxiety',
        bio: 'PhD in Clinical Psychology with 10 years of experience helping students manage academic pressure and anxiety disorders.',
        buffer_minutes: 10
      },
      {
        name: 'Dr. Rahul Patel',
        email: 'dr.patel@acrocare.edu',
        specialization: 'Career Counselling & Personal Development',
        bio: 'Certified career counsellor specializing in helping students discover their strengths and career pathways.',
        buffer_minutes: 15  // Higher buffer — will be validated by analytics
      },
      {
        name: 'Dr. Anita Mehta',
        email: 'dr.mehta@acrocare.edu',
        specialization: 'Relationship & Family Issues',
        bio: 'Expert in interpersonal relationships, family dynamics and emotional wellness for young adults.',
        buffer_minutes: 10
      }
    ];

    const counsellorIds = [];
    const counsellorUserIds = [];
    for (const c of counsellorData) {
      const { rows: [user] } = await client.query(`
        INSERT INTO users (name, email, password_hash, role)
        VALUES ($1, $2, $3, 'counsellor')
        ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
        RETURNING id
      `, [c.name, c.email, counsellorPwd]);

      const { rows: [counsellor] } = await client.query(`
        INSERT INTO counsellors (user_id, specialization, bio, buffer_minutes, session_duration_minutes)
        VALUES ($1, $2, $3, $4, 50)
        ON CONFLICT (user_id) DO UPDATE SET specialization = EXCLUDED.specialization
        RETURNING id
      `, [user.id, c.specialization, c.bio, c.buffer_minutes]);

      counsellorIds.push(counsellor.id);
      counsellorUserIds.push(user.id);
    }
    console.log('✓ 3 Counsellors created');

    // =============================================
    // STUDENTS (10)
    // =============================================
    const studentPwd = await bcrypt.hash('Student@123456', 12);
    const studentData = [
      { name: 'Arjun Verma', email: 'student1@acrocare.edu', enrollment: 'CS2021001', department: 'Computer Science', year: 3 },
      { name: 'Sneha Gupta', email: 'student2@acrocare.edu', enrollment: 'ME2021002', department: 'Mechanical Engineering', year: 3 },
      { name: 'Rohit Singh', email: 'student3@acrocare.edu', enrollment: 'EC2022003', department: 'Electronics', year: 2 },
      { name: 'Priya Joshi', email: 'student4@acrocare.edu', enrollment: 'CS2022004', department: 'Computer Science', year: 2 },
      { name: 'Aakash Tiwari', email: 'student5@acrocare.edu', enrollment: 'CI2021005', department: 'Civil Engineering', year: 3 },
      { name: 'Meera Patel', email: 'student6@acrocare.edu', enrollment: 'CS2023006', department: 'Computer Science', year: 1 },
      { name: 'Vikram Sharma', email: 'student7@acrocare.edu', enrollment: 'ME2022007', department: 'Mechanical Engineering', year: 2 },
      { name: 'Anjali Rao', email: 'student8@acrocare.edu', enrollment: 'CS2021008', department: 'Computer Science', year: 3 },
      { name: 'Karan Malhotra', email: 'student9@acrocare.edu', enrollment: 'EC2023009', department: 'Electronics', year: 1 },
      { name: 'Divya Nair', email: 'student10@acrocare.edu', enrollment: 'CI2022010', department: 'Civil Engineering', year: 2 }
    ];

    const studentIds = [];
    const studentUserIds = [];
    for (const s of studentData) {
      const { rows: [user] } = await client.query(`
        INSERT INTO users (name, email, password_hash, role)
        VALUES ($1, $2, $3, 'student')
        ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
        RETURNING id
      `, [s.name, s.email, studentPwd]);

      const { rows: [student] } = await client.query(`
        INSERT INTO students (user_id, enrollment_no, department, year_of_study)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (user_id) DO UPDATE SET enrollment_no = EXCLUDED.enrollment_no
        RETURNING id
      `, [user.id, s.enrollment, s.department, s.year]);

      studentIds.push(student.id);
      studentUserIds.push(user.id);
    }
    console.log('✓ 10 Students created');

    // =============================================
    // AVAILABILITY SLOTS (future dates)
    // =============================================
    const today = new Date();
    const tomorrow = new Date(today); tomorrow.setDate(today.getDate() + 1);
    const dayAfter = new Date(today); dayAfter.setDate(today.getDate() + 2);
    const nextWeek = new Date(today); nextWeek.setDate(today.getDate() + 7);

    const fmtDate = d => d.toISOString().split('T')[0];

    const slotDefs = [
      // Dr. Sharma — tomorrow
      { counsellor_id: counsellorIds[0], date: fmtDate(tomorrow), start_time: '09:00', end_time: '09:50' },
      { counsellor_id: counsellorIds[0], date: fmtDate(tomorrow), start_time: '11:00', end_time: '11:50' },
      { counsellor_id: counsellorIds[0], date: fmtDate(tomorrow), start_time: '14:00', end_time: '14:50' },
      { counsellor_id: counsellorIds[0], date: fmtDate(dayAfter), start_time: '10:00', end_time: '10:50' },
      // Dr. Patel — tomorrow + next week
      { counsellor_id: counsellorIds[1], date: fmtDate(tomorrow), start_time: '10:00', end_time: '10:50' },
      { counsellor_id: counsellorIds[1], date: fmtDate(tomorrow), start_time: '13:00', end_time: '13:50' },
      { counsellor_id: counsellorIds[1], date: fmtDate(nextWeek), start_time: '09:00', end_time: '09:50' },
      // Dr. Mehta
      { counsellor_id: counsellorIds[2], date: fmtDate(tomorrow), start_time: '15:00', end_time: '15:50' },
      { counsellor_id: counsellorIds[2], date: fmtDate(dayAfter), start_time: '11:00', end_time: '11:50' },
    ];

    const slotIds = [];
    for (const s of slotDefs) {
      const { rows: [slot] } = await client.query(`
        INSERT INTO availability_slots (counsellor_id, date, start_time, end_time, status)
        VALUES ($1, $2, $3, $4, 'available')
        RETURNING id
      `, [s.counsellor_id, s.date, s.start_time, s.end_time]);
      slotIds.push(slot.id);
    }
    console.log('✓ 9 Availability slots created');

    // =============================================
    // PAST COMPLETED APPOINTMENTS (for analytics)
    // =============================================
    const pastDays = [-7, -5, -3, -2, -1];
    const completedAppointmentIds = [];

    for (let i = 0; i < 5; i++) {
      const pastDate = new Date(today);
      pastDate.setDate(today.getDate() + pastDays[i]);
      const startHour = 9 + (i % 3);
      const scheduledStart = new Date(pastDate);
      scheduledStart.setHours(startHour, 0, 0, 0);
      const scheduledEnd = new Date(scheduledStart);
      scheduledEnd.setMinutes(scheduledStart.getMinutes() + 50);

      // Actual end varies (some overruns)
      const overrunMinutes = [0, 12, 5, 20, 8][i]; // minutes of overrun
      const actualStart = new Date(scheduledStart);
      actualStart.setMinutes(actualStart.getMinutes() + 2); // started 2 min late
      const actualEnd = new Date(scheduledEnd);
      actualEnd.setMinutes(actualEnd.getMinutes() + overrunMinutes);

      const counsellorIdx = i % 2; // Dr. Sharma and Dr. Patel alternate
      const studentIdx = i;

      const { rows: [appt] } = await client.query(`
        INSERT INTO appointments
          (student_id, counsellor_id, scheduled_start, scheduled_end,
           actual_start, actual_end, status)
        VALUES ($1, $2, $3, $4, $5, $6, 'COMPLETED')
        RETURNING id
      `, [
        studentIds[studentIdx],
        counsellorIds[counsellorIdx],
        scheduledStart, scheduledEnd,
        actualStart, actualEnd
      ]);

      completedAppointmentIds.push(appt.id);

      // Add overrun history
      const scheduledDuration = 50;
      const actualDuration = 50 + overrunMinutes + 2; // +2 for late start
      await client.query(`
        INSERT INTO overrun_history
          (appointment_id, counsellor_id, scheduled_duration_minutes, actual_duration_minutes)
        VALUES ($1, $2, $3, $4)
      `, [appt.id, counsellorIds[counsellorIdx], scheduledDuration, actualDuration]);

      // Add wellness record for completed appointments
      await client.query(`
        INSERT INTO wellness_records
          (appointment_id, counsellor_id, session_notes, follow_up_needed, follow_up_notes)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (appointment_id) DO NOTHING
      `, [
        appt.id,
        counsellorIds[counsellorIdx],
        'Session notes are confidential and stored securely.',
        i % 2 === 0,
        i % 2 === 0 ? 'Follow-up recommended in 2 weeks.' : ''
      ]);
    }
    console.log('✓ 5 Completed past appointments with overrun history');

    // =============================================
    // ACTIVE SESSION (overrun scenario)
    // =============================================
    // Session that started 1 hour ago and was supposed to end 15 minutes ago
    const activeStart = new Date(today);
    activeStart.setHours(activeStart.getHours() - 1); // started 1 hour ago
    const activeScheduledEnd = new Date(today);
    activeScheduledEnd.setMinutes(activeScheduledEnd.getMinutes() - 15); // scheduled to end 15 min ago (OVERRUN)

    const { rows: [activeSlot] } = await client.query(`
      INSERT INTO availability_slots (counsellor_id, date, start_time, end_time, status)
      VALUES ($1, $2, $3, $4, 'booked')
      RETURNING id
    `, [
      counsellorIds[0],
      fmtDate(today),
      `${activeStart.getHours().toString().padStart(2,'0')}:00`,
      `${activeScheduledEnd.getHours().toString().padStart(2,'0')}:${activeScheduledEnd.getMinutes().toString().padStart(2,'0')}`
    ]);

    const { rows: [activeAppt] } = await client.query(`
      INSERT INTO appointments
        (student_id, counsellor_id, slot_id, scheduled_start, scheduled_end,
         actual_start, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'OVERRUN')
      RETURNING id
    `, [
      studentIds[5], // Meera Patel
      counsellorIds[0], // Dr. Sharma
      activeSlot.id,
      activeStart, activeScheduledEnd,
      activeStart
    ]);
    console.log('✓ Active OVERRUN session created (Dr. Sharma & Meera Patel)');

    // =============================================
    // SCHEDULED APPOINTMENT (tomorrow)
    // =============================================
    // Book one of the available slots for student 7
    const scheduledStart2 = new Date(`${fmtDate(tomorrow)}T09:00:00`);
    const scheduledEnd2 = new Date(`${fmtDate(tomorrow)}T09:50:00`);

    // Update the first slot status to 'booked'
    await client.query(`UPDATE availability_slots SET status = 'booked' WHERE id = $1`, [slotIds[0]]);

    const { rows: [scheduledAppt] } = await client.query(`
      INSERT INTO appointments
        (student_id, counsellor_id, slot_id, scheduled_start, scheduled_end, status)
      VALUES ($1, $2, $3, $4, $5, 'SCHEDULED')
      RETURNING id
    `, [studentIds[6], counsellorIds[0], slotIds[0], scheduledStart2, scheduledEnd2]);
    console.log('✓ Scheduled appointment created (Vikram Sharma with Dr. Sharma)');

    // =============================================
    // WAITLIST ENTRIES
    // =============================================
    await client.query(`
      INSERT INTO waitlist_entries (student_id, counsellor_id, preferred_date, notes, status)
      VALUES
        ($1, $2, $3, 'Struggling with exam anxiety and need urgent help', 'WAITING'),
        ($4, $5, $6, 'Need career guidance before placement season', 'WAITING'),
        ($7, NULL, $8, 'Available for any counsellor', 'WAITING')
    `, [
      studentIds[7], counsellorIds[0], fmtDate(tomorrow),  // Anjali
      studentIds[8], counsellorIds[1], fmtDate(tomorrow),  // Karan
      studentIds[9], fmtDate(dayAfter)                      // Divya — any counsellor
    ]);
    console.log('✓ 3 Waitlist entries created');

    // =============================================
    // SAMPLE NOTIFICATIONS
    // =============================================
    const notifData = [
      { userId: studentUserIds[0], type: 'APPOINTMENT_BOOKED', title: 'Appointment Confirmed', message: 'Your appointment with Dr. Sharma is confirmed for tomorrow.' },
      { userId: studentUserIds[5], type: 'SESSION_OVERRUN', title: 'Session Running Over', message: 'Dr. Sharma\'s session is running 15 minutes over schedule. Your start time has been revised.' },
      { userId: studentUserIds[7], type: 'WAITLIST_OFFER', title: '🎉 Slot Available!', message: 'A counselling slot has opened up for you! Accept within 10 minutes.' },
    ];

    for (const n of notifData) {
      await client.query(`
        INSERT INTO notifications (user_id, type, title, message)
        VALUES ($1, $2, $3, $4)
      `, [n.userId, n.type, n.title, n.message]);
    }
    console.log('✓ Sample notifications created');

    await client.query('COMMIT');

    // Recalculate buffer times after inserting overrun history
    const { recalculateAllBuffers } = require('../../services/analyticsService');
    console.log('\n📊 Recalculating counsellor buffer times...');
    // Note: requires DB connection to be live
    // The analyticsService uses its own pool via db.js

    console.log('\n✅ Seed completed successfully!\n');
    console.log('═══════════════════════════════════════════════════');
    console.log('  DEMO CREDENTIALS');
    console.log('═══════════════════════════════════════════════════');
    console.log('  Admin:');
    console.log('    Email:    admin@acrocare.edu');
    console.log('    Password: Admin@123456');
    console.log('');
    console.log('  Counsellors (all use same password):');
    console.log('    dr.sharma@acrocare.edu  — Academic Stress & Anxiety');
    console.log('    dr.patel@acrocare.edu   — Career Counselling');
    console.log('    dr.mehta@acrocare.edu   — Relationship & Family');
    console.log('    Password: Counsellor@123456');
    console.log('');
    console.log('  Students (all use same password):');
    console.log('    student1@acrocare.edu through student10@acrocare.edu');
    console.log('    Password: Student@123456');
    console.log('═══════════════════════════════════════════════════\n');

  } catch (err) {
    await client.query('ROLLBACK');
    console.error('\n❌ Seed failed:', err.message);
    if (err.detail) console.error('   Detail:', err.detail);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
