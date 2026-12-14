-- Migration 011: Create audit_logs table
-- IMPORTANT: This table must NEVER store wellness note content.
-- Only appointment/session metadata for audit purposes.
CREATE TABLE IF NOT EXISTS audit_logs (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id     UUID REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id   UUID,
  description TEXT,
  ip_address  INET,
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

-- Migration 012: Create overrun_history table (for adaptive buffer analytics)
CREATE TABLE IF NOT EXISTS overrun_history (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  appointment_id    UUID NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  counsellor_id     UUID NOT NULL REFERENCES counsellors(id) ON DELETE CASCADE,
  scheduled_duration_minutes INTEGER NOT NULL,
  actual_duration_minutes    INTEGER,
  overrun_minutes            INTEGER GENERATED ALWAYS AS (
    GREATEST(0, actual_duration_minutes - scheduled_duration_minutes)
  ) STORED,
  recorded_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_overrun_counsellor ON overrun_history(counsellor_id);
CREATE INDEX IF NOT EXISTS idx_overrun_recorded ON overrun_history(recorded_at DESC);
