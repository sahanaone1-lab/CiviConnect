-- =============================================================================
-- CivicConnect Phase 4 – Migration 005: Supporting Relational Tables
-- Preserves all existing CivicConnect social, timeline, photo, and alert
-- features so Citizen and Authority dashboards share one live database.
-- All foreign keys use ON DELETE RESTRICT to prevent accidental history loss.
-- =============================================================================

-- Additional complaint photographs (supports 1–4 photos per complaint)
CREATE TABLE IF NOT EXISTS public.complaint_images (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  storage_path TEXT NOT NULL UNIQUE,
  alt_text     TEXT NOT NULL DEFAULT '',
  image_kind   TEXT NOT NULL DEFAULT 'evidence' CHECK (image_kind IN ('evidence', 'resolution')),
  uploaded_by  UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaint_images_complaint
  ON public.complaint_images (complaint_id, image_kind);

-- Complaint timeline / audit log
CREATE TABLE IF NOT EXISTS public.complaint_updates (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  actor_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  event_type   TEXT NOT NULL CHECK (event_type IN (
    'submitted', 'classified', 'forwarded', 'viewed', 'in_progress',
    'awaiting', 'resolved', 'reopened', 'assigned', 'priority',
    'remark', 'completed', 'photo', 'feedback'
  )),
  detail       TEXT NOT NULL DEFAULT '' CHECK (char_length(detail) <= 2000),
  image_path   TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaint_updates_complaint
  ON public.complaint_updates (complaint_id, created_at ASC);

-- Public discussion comments on complaints
CREATE TABLE IF NOT EXISTS public.complaint_comments (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  user_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  body         TEXT NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 1500),
  deleted_at   TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_complaint_comments_complaint
  ON public.complaint_comments (complaint_id, created_at ASC)
  WHERE deleted_at IS NULL;

-- Citizen reactions: affected ("I'm affected too"), bookmark, follow issue
CREATE TABLE IF NOT EXISTS public.complaint_reactions (
  user_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  complaint_id UUID NOT NULL REFERENCES public.complaints(id) ON DELETE RESTRICT,
  kind         TEXT NOT NULL CHECK (kind IN ('affected', 'bookmark', 'follow')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, complaint_id, kind)
);

CREATE INDEX IF NOT EXISTS idx_complaint_reactions_complaint_kind
  ON public.complaint_reactions (complaint_id, kind);

-- Citizen-to-citizen follow graph
CREATE TABLE IF NOT EXISTS public.user_follows (
  follower_id  UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  following_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (follower_id, following_id),
  CONSTRAINT chk_no_self_follow CHECK (follower_id <> following_id)
);

CREATE INDEX IF NOT EXISTS idx_user_follows_following
  ON public.user_follows (following_id);

-- Notifications linked to complaints and timeline events
CREATE TABLE IF NOT EXISTS public.notifications (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  complaint_id UUID REFERENCES public.complaints(id) ON DELETE RESTRICT,
  event_id     UUID REFERENCES public.complaint_updates(id) ON DELETE RESTRICT,
  type         TEXT NOT NULL CHECK (type IN ('affected', 'comment', 'status', 'announcement')),
  title        TEXT NOT NULL,
  description  TEXT NOT NULL,
  is_read      BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read, created_at DESC);

-- Keep complaints.affected_count synchronized automatically from complaint_reactions
CREATE OR REPLACE FUNCTION public.sync_affected_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.kind = 'affected' THEN
    UPDATE public.complaints
      SET affected_count = affected_count + 1
      WHERE id = NEW.complaint_id;
  ELSIF TG_OP = 'DELETE' AND OLD.kind = 'affected' THEN
    UPDATE public.complaints
      SET affected_count = GREATEST(0, affected_count - 1)
      WHERE id = OLD.complaint_id;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_affected_count ON public.complaint_reactions;
CREATE TRIGGER trg_sync_affected_count
  AFTER INSERT OR DELETE ON public.complaint_reactions
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_affected_count();
