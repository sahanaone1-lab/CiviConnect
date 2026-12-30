-- =============================================================================
-- CivicConnect Phase 4 – Migration 007: Supabase Storage Buckets & Policies
-- Buckets:
--   1. complaint-images   (private; citizen-uploaded complaint photographs)
--   2. resolution-images  (private; authority-uploaded repair photographs)
-- Path convention avoids PII (no email, phone, username, or Aadhaar):
--   complaints/<random_uuid>.<ext>
--   resolutions/<complaint_uuid>/<random_uuid>.<ext>
-- =============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'complaint-images',
  'complaint-images',
  FALSE,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'resolution-images',
  'resolution-images',
  FALSE,
  5242880, -- 5 MB
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = FALSE,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- -----------------------------------------------------------------------------
-- Storage RLS policies for complaint-images
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS complaint_images_upload_auth ON storage.objects;
CREATE POLICY complaint_images_upload_auth ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'complaint-images'
    AND (storage.foldername(name))[1] = 'complaints'
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
  );

DROP POLICY IF EXISTS complaint_images_read_permitted ON storage.objects;
CREATE POLICY complaint_images_read_permitted ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'complaint-images'
    AND (
      owner = auth.uid()
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.complaints c
        LEFT JOIN public.complaint_images ci ON ci.complaint_id = c.id
        WHERE c.deleted_at IS NULL
          AND (c.image_url = storage.objects.name OR ci.storage_path = storage.objects.name)
          AND (
            c.user_id = auth.uid()
            OR (public.current_user_role() = 'citizen' AND c.is_public = TRUE)
            OR public.can_authority_access_complaint(c.department_id, c.ward_id)
          )
      )
    )
  );

DROP POLICY IF EXISTS complaint_images_delete_owner_or_admin ON storage.objects;
CREATE POLICY complaint_images_delete_owner_or_admin ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'complaint-images'
    AND (owner = auth.uid() OR public.is_admin())
  );

-- -----------------------------------------------------------------------------
-- Storage RLS policies for resolution-images
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS resolution_images_upload_authority ON storage.objects;
CREATE POLICY resolution_images_upload_authority ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'resolution-images'
    AND (storage.foldername(name))[1] = 'resolutions'
    AND lower(storage.extension(name)) IN ('jpg', 'jpeg', 'png', 'webp')
    AND (public.is_authority() OR public.is_admin())
  );

DROP POLICY IF EXISTS resolution_images_read_permitted ON storage.objects;
CREATE POLICY resolution_images_read_permitted ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'resolution-images'
    AND (
      owner = auth.uid()
      OR public.is_admin()
      OR EXISTS (
        SELECT 1
        FROM public.complaints c
        LEFT JOIN public.complaint_images ci ON ci.complaint_id = c.id
        WHERE c.deleted_at IS NULL
          AND (c.resolution_image_url = storage.objects.name OR ci.storage_path = storage.objects.name)
          AND (
            c.user_id = auth.uid()
            OR (public.current_user_role() = 'citizen' AND c.is_public = TRUE)
            OR public.can_authority_access_complaint(c.department_id, c.ward_id)
          )
      )
    )
  );

DROP POLICY IF EXISTS resolution_images_delete_admin ON storage.objects;
CREATE POLICY resolution_images_delete_admin ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'resolution-images'
    AND public.is_admin()
  );
