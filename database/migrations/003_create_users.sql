-- =============================================================================
-- CivicConnect Phase 4 – Migration 003: Users Table
-- Links application profile records to Supabase auth.users.
-- NEVER stores plaintext passwords or raw Aadhaar numbers.
-- Uses ON DELETE RESTRICT to prevent accidentally erasing historical records.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.users (
  id                UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  full_name         TEXT NOT NULL CHECK (char_length(trim(full_name)) >= 1 AND char_length(full_name) <= 120),
  username          TEXT NOT NULL UNIQUE CHECK (username ~ '^[a-z][a-z0-9_]{2,23}$'),
  email             TEXT UNIQUE CHECK (email IS NULL OR email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone             TEXT CHECK (phone IS NULL OR char_length(trim(phone)) BETWEEN 7 AND 25),
  role              TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'authority', 'admin')),
  department_id     UUID REFERENCES public.departments(id) ON DELETE RESTRICT,
  ward_id           UUID REFERENCES public.wards(id) ON DELETE RESTRICT,
  profile_image     TEXT,
  -- Compatibility fields for existing CivicConnect UI & privacy-safe verification
  bio               TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 240),
  locality          TEXT NOT NULL DEFAULT '' CHECK (char_length(locality) <= 150),
  identity_ref_hash TEXT UNIQUE, -- HMAC-SHA256 hash of fictional/verified ID reference; NEVER plaintext Aadhaar
  is_supervisor     BOOLEAN NOT NULL DEFAULT FALSE,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo           BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Citizens cannot be bound to a government department
  CONSTRAINT chk_citizen_no_department CHECK (
    role <> 'citizen' OR department_id IS NULL
  ),
  -- Only authority/admin accounts may carry supervisor privilege
  CONSTRAINT chk_citizen_not_supervisor CHECK (
    role <> 'citizen' OR is_supervisor = FALSE
  )
);

CREATE INDEX IF NOT EXISTS idx_users_username
  ON public.users (username);

CREATE INDEX IF NOT EXISTS idx_users_role
  ON public.users (role);

CREATE INDEX IF NOT EXISTS idx_users_department_id
  ON public.users (department_id)
  WHERE department_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_ward_id
  ON public.users (ward_id)
  WHERE ward_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_users_active
  ON public.users (is_active)
  WHERE deleted_at IS NULL;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.users IS
  'CivicConnect citizen, authority, and admin profiles linked 1:1 to auth.users.';
COMMENT ON COLUMN public.users.identity_ref_hash IS
  'One-way HMAC-SHA256 digest of a verified/fictional identity token. Raw Aadhaar numbers must NEVER be stored.';
COMMENT ON COLUMN public.users.department_id IS
  'Assigned department for authority accounts; MUST be NULL for citizens.';
