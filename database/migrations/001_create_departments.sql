-- =============================================================================
-- CivicConnect Phase 4 – Migration 001: Departments Table
-- Safe, idempotent, non-destructive migration.
-- Requires: pgcrypto (enabled by default in Supabase for gen_random_uuid()).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared trigger helper to keep updated_at current across tables.
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE TABLE IF NOT EXISTS public.departments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_name TEXT NOT NULL CHECK (char_length(trim(department_name)) >= 2),
  department_code TEXT NOT NULL UNIQUE CHECK (department_code ~ '^[A-Z0-9_]{2,20}$'),
  description     TEXT NOT NULL DEFAULT '',
  contact_email   TEXT CHECK (contact_email IS NULL OR contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_phone   TEXT CHECK (contact_phone IS NULL OR char_length(trim(contact_phone)) BETWEEN 7 AND 25),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Ensure case-insensitive uniqueness on department_name while remaining idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS idx_departments_name_lower
  ON public.departments (LOWER(department_name));

CREATE INDEX IF NOT EXISTS idx_departments_is_active
  ON public.departments (is_active);

CREATE INDEX IF NOT EXISTS idx_departments_code
  ON public.departments (department_code);

COMMENT ON TABLE public.departments IS
  'Government departments responsible for resolving CivicConnect complaints.';
COMMENT ON COLUMN public.departments.department_code IS
  'Unique uppercase department identifier code (e.g., ROADS, WATER, DRAIN).';
