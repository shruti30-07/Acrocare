-- Migration 004: Create counsellors table
CREATE TABLE IF NOT EXISTS counsellors (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id          UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  specialization   VARCHAR(255) NOT NULL,
  bio              TEXT,
  buffer_minutes   INTEGER NOT NULL DEFAULT 10 CHECK (buffer_minutes >= 0),
  session_duration_minutes INTEGER NOT NULL DEFAULT 50,
  phone            VARCHAR(20),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_counsellors_user_id ON counsellors(user_id);
