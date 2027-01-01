-- =============================================================================
-- CivicConnect Migration 011: Amazon S3 & CloudFront Media Metadata
-- Idempotent & non-destructive. Keeps Supabase Storage columns intact during
-- and after migration until explicitly approved for cleanup.
-- =============================================================================

begin;

-- 1. Extend existing complaint_images with S3 & thumbnail metadata
alter table public.complaint_images
  add column if not exists storage_provider text not null default 'supabase'
    check (storage_provider in ('supabase', 's3')),
  add column if not exists s3_key text unique,
  add column if not exists thumbnail_key text,
  add column if not exists content_type text,
  add column if not exists file_size bigint check (file_size is null or file_size >= 0),
  add column if not exists etag text,
  add column if not exists migrated_at timestamptz;

create index if not exists idx_complaint_images_provider
  on public.complaint_images (storage_provider, complaint_id);

-- 2. Extend complaints primary/resolution image metadata (backward compatible)
alter table public.complaints
  add column if not exists image_storage_provider text not null default 'supabase'
    check (image_storage_provider in ('supabase', 's3')),
  add column if not exists image_thumbnail_key text,
  add column if not exists resolution_image_provider text not null default 'supabase'
    check (resolution_image_provider in ('supabase', 's3')),
  add column if not exists resolution_thumbnail_key text;

-- 3. Extend complaint_updates resolution photo metadata
alter table public.complaint_updates
  add column if not exists image_provider text not null default 'supabase'
    check (image_provider in ('supabase', 's3')),
  add column if not exists image_s3_key text,
  add column if not exists image_thumbnail_key text;

-- 4. Extend users profile image metadata (for CloudFront avatars & versioning)
alter table public.users
  add column if not exists profile_image_provider text not null default 'supabase'
    check (profile_image_provider in ('supabase', 's3')),
  add column if not exists profile_image_key text,
  add column if not exists profile_thumbnail_key text,
  add column if not exists profile_image_version text;

-- 5. Unified media ledger for all S3 objects (complaints, resolutions, profiles,
--    and private chat attachments). Enables resumable/idempotent migration and
--    server-side ownership & integrity verification.
create table if not exists public.media_assets (
  id               uuid primary key default gen_random_uuid(),
  object_key       text not null unique,
  thumbnail_key    text,
  storage_provider text not null default 's3'
    check (storage_provider in ('supabase', 's3')),
  category         text not null
    check (category in ('complaint', 'resolution', 'profile', 'chat')),
  content_type     text not null
    check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  file_size        bigint not null check (file_size >= 0 and file_size <= 5242880),
  sha256           text,
  etag             text,
  complaint_id     uuid references public.complaints(id) on delete restrict,
  user_id          uuid not null references public.users(id) on delete restrict,
  is_private       boolean not null default false,
  source_path      text,
  uploaded_at      timestamptz not null default now()
);

create index if not exists idx_media_assets_complaint
  on public.media_assets (complaint_id, category) where complaint_id is not null;
create index if not exists idx_media_assets_user
  on public.media_assets (user_id, category);
create index if not exists idx_media_assets_source
  on public.media_assets (source_path) where source_path is not null;
create index if not exists idx_media_assets_provider_uploaded
  on public.media_assets (storage_provider, uploaded_at desc);

alter table public.media_assets enable row level security;
revoke all on public.media_assets from public, anon, authenticated;
grant select, insert, update on public.media_assets to service_role;

-- 6. Extend public_profiles view to expose non-PII S3 avatar metadata
create or replace view public.public_profiles as
  select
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
    created_at,
    profile_image_provider,
    profile_image_key,
    profile_thumbnail_key,
    profile_image_version
  from public.users
  where is_active = true and deleted_at is null;

grant select on public.public_profiles to authenticated;

commit;
