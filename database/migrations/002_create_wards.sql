-- =============================================================================
-- CivicConnect Phase 4 – Migration 002: Wards Table
-- Safe, idempotent, non-destructive migration.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.wards (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ward_number TEXT NOT NULL CHECK (char_length(trim(ward_number)) >= 1),
  ward_name   TEXT NOT NULL CHECK (char_length(trim(ward_name)) >= 2),
  city        TEXT NOT NULL CHECK (char_length(trim(city)) >= 2),
  district    TEXT NOT NULL CHECK (char_length(trim(district)) >= 2),
  state       TEXT NOT NULL CHECK (char_length(trim(state)) >= 2),
  pincode     TEXT NOT NULL CHECK (pincode ~ '^[0-9]{4,10}$'),
  is_demo     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate ward numbers within the same city (case-insensitive).
CREATE UNIQUE INDEX IF NOT EXISTS idx_wards_city_ward_number_unique
  ON public.wards (LOWER(city), LOWER(ward_number));

CREATE INDEX IF NOT EXISTS idx_wards_city
  ON public.wards (LOWER(city));

CREATE INDEX IF NOT EXISTS idx_wards_district_state
  ON public.wards (LOWER(state), LOWER(district));

CREATE INDEX IF NOT EXISTS idx_wards_pincode
  ON public.wards (pincode);

COMMENT ON TABLE public.wards IS
  'Locality and ward records used to associate citizens and complaints with geographic zones.';
COMMENT ON COLUMN public.wards.is_demo IS
  'TRUE for clearly labelled fictional/demo ward records used for testing.';
