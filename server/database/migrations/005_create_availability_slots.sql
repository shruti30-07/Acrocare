-- Migration 005: Create availability_slots table
CREATE TABLE IF NOT EXISTS availability_slots (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  counsellor_id UUID NOT NULL REFERENCES counsellors(id) ON DELETE CASCADE,
  date          DATE NOT NULL,
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  status        VARCHAR(20) NOT NULL DEFAULT 'available'
                CHECK (status IN ('available', 'booked', 'blocked', 'cancelled')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_slot_times CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_slots_counsellor_date ON availability_slots(counsellor_id, date);
CREATE INDEX IF NOT EXISTS idx_slots_status ON availability_slots(status);
