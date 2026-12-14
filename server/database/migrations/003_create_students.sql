-- Migration 003: Create students table
CREATE TABLE IF NOT EXISTS students (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  enrollment_no VARCHAR(50) NOT NULL UNIQUE,
  department    VARCHAR(100) NOT NULL,
  year_of_study INTEGER CHECK (year_of_study BETWEEN 1 AND 6),
  phone         VARCHAR(20),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_students_user_id ON students(user_id);
CREATE INDEX IF NOT EXISTS idx_students_enrollment ON students(enrollment_no);
