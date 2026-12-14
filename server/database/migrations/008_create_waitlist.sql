-- Migration 008: Create waitlist tables
CREATE TABLE IF NOT EXISTS waitlist_entries (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  student_id    UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  counsellor_id UUID REFERENCES counsellors(id) ON DELETE CASCADE,  -- NULL = any counsellor
  preferred_date DATE,
  preferred_start TIME,
  preferred_end   TIME,
  priority        INTEGER NOT NULL DEFAULT 0,  -- 0 = FIFO, higher = elevated priority
  status          VARCHAR(20) NOT NULL DEFAULT 'WAITING'
                  CHECK (status IN ('WAITING', 'OFFERED', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'REMOVED')),
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS waitlist_offers (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  waitlist_entry_id UUID NOT NULL REFERENCES waitlist_entries(id) ON DELETE CASCADE,
  appointment_id    UUID REFERENCES appointments(id) ON DELETE SET NULL,
  slot_id           UUID REFERENCES availability_slots(id) ON DELETE SET NULL,
  offered_start     TIMESTAMPTZ NOT NULL,
  offered_end       TIMESTAMPTZ NOT NULL,
  expires_at        TIMESTAMPTZ NOT NULL,
  status            VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                    CHECK (status IN ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  responded_at      TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_waitlist_student ON waitlist_entries(student_id);
CREATE INDEX IF NOT EXISTS idx_waitlist_counsellor ON waitlist_entries(counsellor_id);
CREATE INDEX IF NOT EXISTS idx_waitlist_status ON waitlist_entries(status);
CREATE INDEX IF NOT EXISTS idx_waitlist_offers_entry ON waitlist_offers(waitlist_entry_id);
CREATE INDEX IF NOT EXISTS idx_waitlist_offers_status ON waitlist_offers(status);
