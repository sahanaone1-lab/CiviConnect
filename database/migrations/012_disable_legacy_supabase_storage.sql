-- =============================================================================
-- CivicConnect Migration 012: Disable Legacy Supabase Storage Permissions
-- Safe & non-destructive. Drops obsolete storage.objects RLS policies for
-- complaint-images and resolution-images now that Amazon S3 + CloudFront is
-- the exclusive image storage and delivery provider.
--
-- Does NOT delete any public.* tables, Auth users, or Amazon S3 objects.
-- Run once in the Supabase SQL Editor after cleanup is verified.
-- =============================================================================

begin;

drop policy if exists complaint_images_upload_auth on storage.objects;
drop policy if exists complaint_images_read_permitted on storage.objects;
drop policy if exists complaint_images_delete_owner_or_admin on storage.objects;

drop policy if exists resolution_images_upload_authority on storage.objects;
drop policy if exists resolution_images_read_permitted on storage.objects;
drop policy if exists resolution_images_delete_admin on storage.objects;

-- Ensure buckets remain private and reject uploads even if called directly.
update storage.buckets
  set public = false,
      file_size_limit = 1
  where id in ('complaint-images', 'resolution-images');

commit;
