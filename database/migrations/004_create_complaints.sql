-- =============================================================================
-- CivicConnect Phase 4 – Migration 004: Complaints Table
-- Core relational table shared by Citizen and Authority dashboards.
-- Uses ON DELETE RESTRICT to preserve historical complaints.
-- =============================================================================

CREATE SEQUENCE IF NOT EXISTS public.complaint_number_seq
  START WITH 1
  INCREMENT BY 1
  NO MAXVALUE
  CACHE 1;

CREATE TABLE IF NOT EXISTS public.complaints (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_number     TEXT NOT NULL UNIQUE,
  user_id              UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  department_id        UUID REFERENCES public.departments(id) ON DELETE RESTRICT,
  ward_id              UUID REFERENCES public.wards(id) ON DELETE RESTRICT,
  assigned_officer_id  UUID REFERENCES public.users(id) ON DELETE RESTRICT,
  title                TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 5 AND 150),
  description          TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 15 AND 3000),
  category             TEXT NOT NULL CHECK (category IN (
    'Road pothole',
    'Drainage overflow',
    'Water leakage',
    'Garbage overflow',
    'Streetlight failure',
    'Road damage',
    'Footpath damage',
    'Other civic issues'
  )),
  image_url            TEXT,
  latitude             DOUBLE PRECISION CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude            DOUBLE PRECISION CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  priority             TEXT NOT NULL DEFAULT 'low' CHECK (priority IN ('critical', 'high', 'low')),
  status               TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN (
    'Submitted',
    'Viewed',
    'In Progress',
    'Awaiting Citizen Confirmation',
    'Confirmed Resolved',
    'Reopened'
  )),
  affected_count       INTEGER NOT NULL DEFAULT 0 CHECK (affected_count >= 0),
  ai_classification    TEXT,
  ai_confidence        NUMERIC(5,2) CHECK (ai_confidence IS NULL OR (ai_confidence >= 0 AND ai_confidence <= 100)),
  -- Compatibility fields for existing CivicConnect UI
  locality_text        TEXT NOT NULL DEFAULT '' CHECK (char_length(locality_text) <= 200),
  resolution_notes     TEXT,
  resolution_image_url TEXT,
  share_count          INTEGER NOT NULL DEFAULT 0 CHECK (share_count >= 0),
  is_public            BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo              BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_at           TIMESTAMPTZ,
  submitted_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auto-generate readable complaint_number (e.g., CC-00001) when not provided.
CREATE OR REPLACE FUNCTION public.assign_complaint_number()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.complaint_number IS NULL OR trim(NEW.complaint_number) = '' THEN
    NEW.complaint_number := 'CC-' || lpad(nextval('public.complaint_number_seq')::TEXT, 5, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_complaints_assign_number ON public.complaints;
CREATE TRIGGER trg_complaints_assign_number
  BEFORE INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.assign_complaint_number();

DROP TRIGGER IF EXISTS trg_complaints_updated_at ON public.complaints;
CREATE TRIGGER trg_complaints_updated_at
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Required query indexes
CREATE INDEX IF NOT EXISTS idx_complaints_priority
  ON public.complaints (priority);

CREATE INDEX IF NOT EXISTS idx_complaints_status
  ON public.complaints (status);

CREATE INDEX IF NOT EXISTS idx_complaints_category
  ON public.complaints (category);

CREATE INDEX IF NOT EXISTS idx_complaints_department_id
  ON public.complaints (department_id);

CREATE INDEX IF NOT EXISTS idx_complaints_ward_id
  ON public.complaints (ward_id);

CREATE INDEX IF NOT EXISTS idx_complaints_user_id
  ON public.complaints (user_id);

CREATE INDEX IF NOT EXISTS idx_complaints_submitted_at
  ON public.complaints (submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_complaints_dept_status
  ON public.complaints (department_id, status)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_complaints_ward_priority
  ON public.complaints (ward_id, priority)
  WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_complaints_public_feed
  ON public.complaints (is_public, submitted_at DESC)
  WHERE deleted_at IS NULL;

COMMENT ON TABLE public.complaints IS
  'Core CivicConnect complaints table shared by Citizen and Authority dashboards.';
COMMENT ON COLUMN public.complaints.affected_count IS
  'Non-negative count of citizens who confirmed they are affected by this issue.';
COMMENT ON COLUMN public.complaints.ai_confidence IS
  'Optional AI classification confidence score in range 0.00–100.00.';
