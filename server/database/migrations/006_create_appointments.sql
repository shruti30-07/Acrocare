-- Migration 006: Create appointments table with exclusion constraint
-- This is the CORE conflict-prevention mechanism at the database level.
CREATE TABLE IF NOT EXISTS appointments (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id       UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  counsellor_id    UUID NOT NULL REFERENCES counsellors(id) ON DELETE RESTRICT,
  slot_id          UUID REFERENCES availability_slots(id) ON DELETE SET NULL,
  scheduled_start  TIMESTAMPTZ NOT NULL,
  scheduled_end    TIMESTAMPTZ NOT NULL,
  actual_start     TIMESTAMPTZ,
  actual_end       TIMESTAMPTZ,
  status           VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED'
                   CHECK (status IN (
                     'SCHEDULED', 'IN_PROGRESS', 'OVERRUN',
                     'ESCALATED', 'COMPLETED', 'CANCELLED'
                   )),
  cancellation_reason TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_appointment_times CHECK (scheduled_end > scheduled_start)
);

-- ============================================================
-- DATABASE-LEVEL CONFLICT PREVENTION
-- Uses btree_gist to create a GiST index over (counsellor_id, tsrange).
-- PostgreSQL will REJECT any INSERT/UPDATE that creates an overlapping
-- appointment for the same counsellor (excluding cancelled ones).
-- ============================================================
ALTER TABLE appointments
  ADD CONSTRAINT no_overlapping_appointments
  EXCLUDE USING GIST (
    counsellor_id WITH =,
    tstzrange(scheduled_start, scheduled_end, '[)') WITH &&
  )
  WHERE (status <> 'CANCELLED');

CREATE INDEX IF NOT EXISTS idx_appointments_student ON appointments(student_id);
CREATE INDEX IF NOT EXISTS idx_appointments_counsellor ON appointments(counsellor_id);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON appointments(status);
CREATE INDEX IF NOT EXISTS idx_appointments_scheduled_start ON appointments(scheduled_start);
