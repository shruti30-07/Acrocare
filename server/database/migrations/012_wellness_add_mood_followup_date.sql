-- Migration 012: Add mood_at_session and follow_up_date to wellness_records
ALTER TABLE wellness_records
  ADD COLUMN IF NOT EXISTS mood_at_session TEXT,
  ADD COLUMN IF NOT EXISTS follow_up_date  DATE;
