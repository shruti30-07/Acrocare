-- Migration 007: Create wellness_records table (isolated, privacy-protected)
-- PRIVACY: Only counsellors may access session_notes.
-- Admins are blocked at the service layer AND enforced here via comments.
-- This table must NEVER be joined into general appointment queries.
CREATE TABLE IF NOT EXISTS wellness_records (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  appointment_id   UUID NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
  counsellor_id    UUID NOT NULL REFERENCES counsellors(id) ON DELETE CASCADE,
  session_notes    TEXT,           -- PRIVATE: counsellor only, never exposed to admin/student
  follow_up_needed BOOLEAN NOT NULL DEFAULT FALSE,
  follow_up_notes  TEXT,           -- PRIVATE: counsellor only
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Only index counsellor_id and appointment_id — do not expose to general queries
CREATE INDEX IF NOT EXISTS idx_wellness_counsellor ON wellness_records(counsellor_id);
CREATE INDEX IF NOT EXISTS idx_wellness_appointment ON wellness_records(appointment_id);
