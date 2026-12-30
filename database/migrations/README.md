# CivicConnect Phase 4 – Supabase PostgreSQL Migrations

Run these non-destructive, repeatable SQL migrations in numeric order. Do **not** drop tables or reset existing data.

## Execution Order

1. `001_create_departments.sql` – Creates `public.set_updated_at()` and `public.departments`.
2. `002_create_wards.sql` – Creates `public.wards` with unique `(city, ward_number)` constraint.
3. `003_create_users.sql` – Creates `public.users` linked to `auth.users(id)` (`ON DELETE RESTRICT`, no plaintext passwords or raw Aadhaar numbers).
4. `004_create_complaints.sql` – Creates `public.complaints`, auto-numbering sequence `CC-00001`, checks, and indexes.
5. `005_create_supporting_tables.sql` – Creates `complaint_images`, `complaint_updates`, `complaint_comments`, `complaint_reactions`, `user_follows`, `notifications`, and the `affected_count` sync trigger.
6. `006_enable_rls_and_policies.sql` – Creates helper security functions, `public_profiles` view, column-level guard triggers, enables RLS on all tables, and applies Citizen / Authority / Admin policies.
7. `007_setup_storage.sql` – Creates private `complaint-images` and `resolution-images` buckets (5 MB max, JPG/PNG/WebP) with storage RLS policies.
8. `008_seed_initial_data.sql` – Idempotently inserts the 6 required departments and 5 clearly labelled fictional demo wards.
9. `009_grant_api_privileges.sql` – Grants least-privilege SQL permissions to `anon`, `authenticated`, and `service_role` on `public` tables and `complaint_number_seq` (RLS policies remain enforced).

## Option A: Run in Supabase SQL Editor (No CLI Required)

1. Open your Supabase project dashboard → **SQL Editor** → **New query**.
2. Paste and run each file from `001_create_departments.sql` through `008_seed_initial_data.sql` in exact order.
3. Confirm each query reports `Success`.

## Option B: Run with Supabase CLI

```powershell
npx supabase login
npx supabase link --project-ref <YOUR_PROJECT_REF>
# Copy/apply migrations via psql or Supabase SQL Editor using your database URL
```

## Notes

- All foreign keys referencing `users`, `departments`, and `wards` use `ON DELETE RESTRICT` so historical complaints are never accidentally erased.
- Demo citizen and authority accounts are **not** hardcoded into SQL migrations. Run `python -m app.seed_supabase` from `backend/` after setting server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env` to create demo Auth accounts safely.
