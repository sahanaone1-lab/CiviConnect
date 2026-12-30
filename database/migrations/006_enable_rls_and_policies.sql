-- =============================================================================
-- CivicConnect Phase 4 – Migration 006: Row Level Security (RLS) & Guard Triggers
-- Enforces Citizen, Authority, and Administrator permissions in PostgreSQL.
-- Never relies on frontend role checks alone.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Helper SECURITY DEFINER functions (pinned search_path to prevent hijacking)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users
  WHERE id = auth.uid() AND is_active = TRUE AND deleted_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.current_user_department_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT department_id FROM public.users
  WHERE id = auth.uid() AND is_active = TRUE AND deleted_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.current_user_ward_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ward_id FROM public.users
  WHERE id = auth.uid() AND is_active = TRUE AND deleted_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'admin', FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_authority()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'authority', FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_supervisor()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT is_supervisor FROM public.users
     WHERE id = auth.uid() AND role IN ('authority', 'admin')
       AND is_active = TRUE AND deleted_at IS NULL),
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.can_authority_access_complaint(
  p_department_id UUID,
  p_ward_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_authority() AND (
    (public.current_user_department_id() IS NOT NULL AND p_department_id = public.current_user_department_id())
    OR (public.current_user_ward_id() IS NOT NULL AND p_ward_id = public.current_user_ward_id())
  );
$$;

-- Safe non-PII public profile view (excludes email, phone, identity_ref_hash)
CREATE OR REPLACE VIEW public.public_profiles AS
  SELECT
    id,
    full_name,
    username,
    role,
    department_id,
    ward_id,
    profile_image,
    bio,
    locality,
    is_demo,
    created_at
  FROM public.users
  WHERE is_active = TRUE AND deleted_at IS NULL;

GRANT SELECT ON public.public_profiles TO authenticated;

-- -----------------------------------------------------------------------------
-- 2. Column-level protection triggers (complementing row-level RLS policies)
-- -----------------------------------------------------------------------------

-- Prevent self-privilege escalation on public.users
CREATE OR REPLACE FUNCTION public.enforce_user_update_permissions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Service role / SQL migrations / admins bypass self-service restrictions
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.id <> OLD.id
     OR NEW.role <> OLD.role
     OR NEW.department_id IS DISTINCT FROM OLD.department_id
     OR NEW.is_supervisor <> OLD.is_supervisor
     OR NEW.is_active <> OLD.is_active
     OR NEW.is_demo <> OLD.is_demo
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.identity_ref_hash IS DISTINCT FROM OLD.identity_ref_hash
     OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Insufficient permissions to modify protected account fields.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_user_update ON public.users;
CREATE TRIGGER trg_enforce_user_update
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_user_update_permissions();

-- Enforce initial complaint values on client INSERT
CREATE OR REPLACE FUNCTION public.enforce_complaint_insert_defaults()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Citizens must submit as themselves with initial un-escalated fields
  IF NEW.user_id <> auth.uid() THEN
    RAISE EXCEPTION 'Citizens can only submit complaints under their own account.';
  END IF;
  IF NEW.status <> 'Submitted' THEN
    RAISE EXCEPTION 'New complaints must start with status Submitted.';
  END IF;
  IF NEW.priority <> 'low' THEN
    RAISE EXCEPTION 'Priority is managed by authorities or server-side triage.';
  END IF;
  IF NEW.assigned_officer_id IS NOT NULL
     OR NEW.ai_classification IS NOT NULL
     OR NEW.ai_confidence IS NOT NULL
     OR NEW.resolution_notes IS NOT NULL
     OR NEW.resolution_image_url IS NOT NULL THEN
    RAISE EXCEPTION 'Protected authority/AI fields cannot be set during submission.';
  END IF;
  NEW.affected_count := 0;
  NEW.share_count := 0;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_complaint_insert ON public.complaints;
CREATE TRIGGER trg_enforce_complaint_insert
  BEFORE INSERT ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_complaint_insert_defaults();

-- Enforce column-level permissions on complaint UPDATE for citizens & authorities
CREATE OR REPLACE FUNCTION public.enforce_complaint_update_permissions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
  v_supervisor BOOLEAN;
BEGIN
  -- Backend service_role / migrations / admins may perform authorized actions
  IF auth.uid() IS NULL OR public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Immutable identity & audit columns for everyone except admins/service_role
  IF NEW.id <> OLD.id
     OR NEW.complaint_number <> OLD.complaint_number
     OR NEW.user_id <> OLD.user_id
     OR NEW.submitted_at <> OLD.submitted_at
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION 'Immutable complaint fields cannot be modified.';
  END IF;

  v_role := public.current_user_role();
  v_supervisor := public.is_supervisor();

  IF v_role = 'citizen' THEN
    IF OLD.user_id <> auth.uid() THEN
      RAISE EXCEPTION 'Citizens may only update their own complaints.';
    END IF;
    -- Block authority- or system-controlled fields
    IF NEW.priority <> OLD.priority
       OR NEW.department_id IS DISTINCT FROM OLD.department_id
       OR NEW.assigned_officer_id IS DISTINCT FROM OLD.assigned_officer_id
       OR NEW.ai_classification IS DISTINCT FROM OLD.ai_classification
       OR NEW.ai_confidence IS DISTINCT FROM OLD.ai_confidence
       OR NEW.affected_count <> OLD.affected_count
       OR NEW.share_count <> OLD.share_count
       OR NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes
       OR NEW.resolution_image_url IS DISTINCT FROM OLD.resolution_image_url
       OR NEW.is_demo <> OLD.is_demo THEN
      RAISE EXCEPTION 'Citizens cannot modify priority, department assignment, AI fields, or resolution fields.';
    END IF;
    -- Citizens may edit details only while still Submitted
    IF (NEW.title <> OLD.title
        OR NEW.description <> OLD.description
        OR NEW.category <> OLD.category
        OR NEW.image_url IS DISTINCT FROM OLD.image_url
        OR NEW.latitude IS DISTINCT FROM OLD.latitude
        OR NEW.longitude IS DISTINCT FROM OLD.longitude
        OR NEW.ward_id IS DISTINCT FROM OLD.ward_id
        OR NEW.locality_text <> OLD.locality_text)
       AND OLD.status <> 'Submitted' THEN
      RAISE EXCEPTION 'Complaint details can only be edited while status is Submitted.';
    END IF;
    -- Citizens may only Confirm Resolved or Reopen
    IF NEW.status <> OLD.status THEN
      IF NOT (
        (OLD.status = 'Awaiting Citizen Confirmation' AND NEW.status IN ('Confirmed Resolved', 'Reopened'))
        OR (OLD.status = 'Confirmed Resolved' AND NEW.status = 'Reopened')
      ) THEN
        RAISE EXCEPTION 'Citizens can only confirm resolution or reopen an awaited/resolved complaint.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF v_role = 'authority' THEN
    IF NOT public.can_authority_access_complaint(OLD.department_id, OLD.ward_id) THEN
      RAISE EXCEPTION 'Complaint is outside your department or ward scope.';
    END IF;
    -- Authorities cannot spoof citizen-owned content or directly confirm resolution
    IF NEW.title <> OLD.title
       OR NEW.description <> OLD.description
       OR NEW.category <> OLD.category
       OR NEW.image_url IS DISTINCT FROM OLD.image_url
       OR NEW.affected_count <> OLD.affected_count
       OR NEW.share_count <> OLD.share_count THEN
      RAISE EXCEPTION 'Authorities cannot overwrite citizen-submitted complaint content.';
    END IF;
    IF NEW.status <> OLD.status AND NEW.status = 'Confirmed Resolved' THEN
      RAISE EXCEPTION 'Only the reporting citizen can confirm a complaint as resolved.';
    END IF;
    -- Non-supervisors cannot override priority or reassign department/officer
    IF NOT v_supervisor THEN
      IF NEW.priority <> OLD.priority
         OR NEW.department_id IS DISTINCT FROM OLD.department_id
         OR NEW.assigned_officer_id IS DISTINCT FROM OLD.assigned_officer_id THEN
        RAISE EXCEPTION 'Supervisor privileges required to override priority or reassign complaints.';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Unauthorized complaint update.';
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_complaint_update ON public.complaints;
CREATE TRIGGER trg_enforce_complaint_update
  BEFORE UPDATE ON public.complaints
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_complaint_update_permissions();

-- Auto-create public.users profile row safely on Supabase Auth signup
-- ONLY when raw_user_meta_data supplies a valid username; always forces role='citizen'.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_full_name TEXT;
BEGIN
  v_username := lower(trim(COALESCE(NEW.raw_user_meta_data->>'username', '')));
  v_full_name := trim(COALESCE(NEW.raw_user_meta_data->>'full_name', v_username));

  IF v_username ~ '^[a-z][a-z0-9_]{2,23}$' THEN
    INSERT INTO public.users (id, full_name, username, email, phone, role, department_id, is_supervisor)
    VALUES (
      NEW.id,
      v_full_name,
      v_username,
      NULLIF(NEW.email, ''),
      NULLIF(NEW.phone, ''),
      'citizen', -- NEVER trust client signup metadata for elevated roles
      NULL,
      FALSE
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 3. Enable RLS on ALL application tables
-- -----------------------------------------------------------------------------
ALTER TABLE public.departments         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wards               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_images    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_updates   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_comments  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaint_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_follows        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications       ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 4. Policies: departments
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS departments_select_active ON public.departments;
CREATE POLICY departments_select_active ON public.departments
  FOR SELECT
  TO authenticated, anon
  USING (is_active = TRUE OR public.is_admin());

DROP POLICY IF EXISTS departments_admin_manage ON public.departments;
CREATE POLICY departments_admin_manage ON public.departments
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 5. Policies: wards
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS wards_select_all ON public.wards;
CREATE POLICY wards_select_all ON public.wards
  FOR SELECT
  TO authenticated, anon
  USING (TRUE);

DROP POLICY IF EXISTS wards_admin_manage ON public.wards;
CREATE POLICY wards_admin_manage ON public.wards
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. Policies: users (private fields protected!)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS users_select_own_or_admin ON public.users;
CREATE POLICY users_select_own_or_admin ON public.users
  FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_admin()
    OR (public.is_authority() AND department_id = public.current_user_department_id())
  );

DROP POLICY IF EXISTS users_insert_self_citizen ON public.users;
CREATE POLICY users_insert_self_citizen ON public.users
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (id = auth.uid() AND role = 'citizen' AND department_id IS NULL AND is_supervisor = FALSE)
    OR public.is_admin()
  );

DROP POLICY IF EXISTS users_update_own_or_admin ON public.users;
CREATE POLICY users_update_own_or_admin ON public.users
  FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- No DELETE policy for citizens/authorities (prefer soft delete via deleted_at / is_active)
DROP POLICY IF EXISTS users_delete_admin ON public.users;
CREATE POLICY users_delete_admin ON public.users
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- 7. Policies: complaints
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS complaints_select_policy ON public.complaints;
CREATE POLICY complaints_select_policy ON public.complaints
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL AND (
      public.is_admin()
      OR user_id = auth.uid()
      OR (public.current_user_role() = 'citizen' AND is_public = TRUE)
      OR public.can_authority_access_complaint(department_id, ward_id)
    )
  );

DROP POLICY IF EXISTS complaints_insert_citizen ON public.complaints;
CREATE POLICY complaints_insert_citizen ON public.complaints
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND status = 'Submitted'
    AND priority = 'low'
    AND deleted_at IS NULL
  );

DROP POLICY IF EXISTS complaints_update_policy ON public.complaints;
CREATE POLICY complaints_update_policy ON public.complaints
  FOR UPDATE
  TO authenticated
  USING (
    deleted_at IS NULL AND (
      public.is_admin()
      OR user_id = auth.uid()
      OR public.can_authority_access_complaint(department_id, ward_id)
    )
  )
  WITH CHECK (
    deleted_at IS NULL AND (
      public.is_admin()
      OR user_id = auth.uid()
      OR public.can_authority_access_complaint(department_id, ward_id)
    )
  );

DROP POLICY IF EXISTS complaints_delete_admin ON public.complaints;
CREATE POLICY complaints_delete_admin ON public.complaints
  FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- 8. Policies: supporting tables
-- -----------------------------------------------------------------------------
-- complaint_images
DROP POLICY IF EXISTS complaint_images_select ON public.complaint_images;
CREATE POLICY complaint_images_select ON public.complaint_images
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id AND c.deleted_at IS NULL
        AND (
          public.is_admin()
          OR c.user_id = auth.uid()
          OR (public.current_user_role() = 'citizen' AND c.is_public = TRUE)
          OR public.can_authority_access_complaint(c.department_id, c.ward_id)
        )
    )
  );

DROP POLICY IF EXISTS complaint_images_insert ON public.complaint_images;
CREATE POLICY complaint_images_insert ON public.complaint_images
  FOR INSERT
  TO authenticated
  WITH CHECK (
    uploaded_by = auth.uid() AND (
      (image_kind = 'evidence' AND EXISTS (
        SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.user_id = auth.uid()
      ))
      OR (image_kind = 'resolution' AND (
        public.is_admin()
        OR EXISTS (
          SELECT 1 FROM public.complaints c
          WHERE c.id = complaint_id
            AND public.can_authority_access_complaint(c.department_id, c.ward_id)
        )
      ))
    )
  );

-- complaint_updates (timeline)
DROP POLICY IF EXISTS complaint_updates_select ON public.complaint_updates;
CREATE POLICY complaint_updates_select ON public.complaint_updates
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id AND c.deleted_at IS NULL
        AND (
          public.is_admin()
          OR c.user_id = auth.uid()
          OR (public.current_user_role() = 'citizen' AND c.is_public = TRUE)
          OR public.can_authority_access_complaint(c.department_id, c.ward_id)
        )
    )
  );

DROP POLICY IF EXISTS complaint_updates_insert ON public.complaint_updates;
CREATE POLICY complaint_updates_insert ON public.complaint_updates
  FOR INSERT
  TO authenticated
  WITH CHECK (
    actor_id = auth.uid() AND (
      public.is_admin()
      OR EXISTS (
        SELECT 1 FROM public.complaints c
        WHERE c.id = complaint_id AND c.user_id = auth.uid()
          AND event_type IN ('submitted', 'resolved', 'reopened', 'feedback')
      )
      OR EXISTS (
        SELECT 1 FROM public.complaints c
        WHERE c.id = complaint_id
          AND public.can_authority_access_complaint(c.department_id, c.ward_id)
          AND event_type IN ('viewed', 'in_progress', 'awaiting', 'assigned', 'priority', 'remark', 'completed', 'photo')
      )
    )
  );

-- complaint_comments
DROP POLICY IF EXISTS complaint_comments_select ON public.complaint_comments;
CREATE POLICY complaint_comments_select ON public.complaint_comments
  FOR SELECT
  TO authenticated
  USING (
    deleted_at IS NULL AND EXISTS (
      SELECT 1 FROM public.complaints c
      WHERE c.id = complaint_id AND c.deleted_at IS NULL
        AND (
          public.is_admin()
          OR c.user_id = auth.uid()
          OR (public.current_user_role() = 'citizen' AND c.is_public = TRUE)
          OR public.can_authority_access_complaint(c.department_id, c.ward_id)
        )
    )
  );

DROP POLICY IF EXISTS complaint_comments_insert ON public.complaint_comments;
CREATE POLICY complaint_comments_insert ON public.complaint_comments
  FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS complaint_comments_update_own ON public.complaint_comments;
CREATE POLICY complaint_comments_update_own ON public.complaint_comments
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- complaint_reactions
DROP POLICY IF EXISTS complaint_reactions_select ON public.complaint_reactions;
CREATE POLICY complaint_reactions_select ON public.complaint_reactions
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR (kind = 'affected' AND EXISTS (
      SELECT 1 FROM public.complaints c WHERE c.id = complaint_id AND c.user_id = auth.uid()
    ))
  );

DROP POLICY IF EXISTS complaint_reactions_manage_own ON public.complaint_reactions;
CREATE POLICY complaint_reactions_manage_own ON public.complaint_reactions
  FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND (kind <> 'affected' OR public.current_user_role() = 'citizen')
  );

DROP POLICY IF EXISTS complaint_reactions_delete_own ON public.complaint_reactions;
CREATE POLICY complaint_reactions_delete_own ON public.complaint_reactions
  FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());

-- user_follows
DROP POLICY IF EXISTS user_follows_select ON public.user_follows;
CREATE POLICY user_follows_select ON public.user_follows
  FOR SELECT
  TO authenticated
  USING (follower_id = auth.uid() OR following_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS user_follows_insert ON public.user_follows;
CREATE POLICY user_follows_insert ON public.user_follows
  FOR INSERT
  TO authenticated
  WITH CHECK (follower_id = auth.uid());

DROP POLICY IF EXISTS user_follows_delete ON public.user_follows;
CREATE POLICY user_follows_delete ON public.user_follows
  FOR DELETE
  TO authenticated
  USING (follower_id = auth.uid());

-- notifications
DROP POLICY IF EXISTS notifications_select_own ON public.notifications;
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;
CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());
