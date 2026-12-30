-- =============================================================================
-- CivicConnect Phase 4 – Migration 009: API Role Table & Sequence Grants
-- Required on Supabase projects where default privileges are not granted
-- automatically to anon, authenticated, and service_role.
-- RLS policies + column guard triggers from 006 remain strictly enforced.
-- =============================================================================

-- 1. Schema usage
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

-- 2. Public read-only reference tables for anonymous visitors
GRANT SELECT ON public.departments TO anon;
GRANT SELECT ON public.wards       TO anon;

-- 3. Authenticated role grants (row & column access strictly controlled by RLS + triggers)
GRANT SELECT ON public.departments     TO authenticated;
GRANT SELECT ON public.wards           TO authenticated;
GRANT SELECT ON public.public_profiles TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.users               TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.complaints          TO authenticated;
GRANT SELECT, INSERT, UPDATE         ON public.complaint_images    TO authenticated;
GRANT SELECT, INSERT                 ON public.complaint_updates   TO authenticated;
GRANT SELECT, INSERT, UPDATE         ON public.complaint_comments  TO authenticated;
GRANT SELECT, INSERT, DELETE         ON public.complaint_reactions TO authenticated;
GRANT SELECT, INSERT, DELETE         ON public.user_follows        TO authenticated;
GRANT SELECT, UPDATE                 ON public.notifications       TO authenticated;

-- Sequence grant required for auto-generating complaint_number (CC-00001) on INSERT
GRANT USAGE, SELECT ON SEQUENCE public.complaint_number_seq TO authenticated;

-- 4. Server-only service_role grants (bypasses RLS; NEVER expose key to frontend)
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- 5. Keep future tables/sequences in public accessible to service_role
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO service_role;
