-- Run once in the Supabase SQL editor. Idempotent & non-destructive.
-- Private records are served through authenticated FastAPI routes only.
-- No browser role can read private chats or modify audit fields.
begin;

alter table public.complaint_comments
  add column if not exists parent_id uuid references public.complaint_comments(id),
  add column if not exists deleted_by uuid references public.users(id),
  add column if not exists deletion_reason text;

revoke update, delete on public.complaint_comments from authenticated, anon;
revoke insert on public.complaint_comments from authenticated, anon;
grant insert(complaint_id, user_id, body) on public.complaint_comments to authenticated;
drop policy if exists complaint_comments_update_own on public.complaint_comments;

create index if not exists comment_history on public.complaint_comments(complaint_id, created_at);
create index if not exists idx_complaints_priority_status_submitted
  on public.complaints(priority, status, submitted_at desc) where deleted_at is null;
create index if not exists idx_complaints_category_submitted
  on public.complaints(category, submitted_at desc) where deleted_at is null;

create table if not exists public.complaint_chats (
  id uuid primary key default gen_random_uuid(),
  complaint_id uuid not null references public.complaints(id),
  officer_id uuid not null references public.users(id),
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(complaint_id, officer_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.complaint_chats(id),
  sender_id uuid not null references public.users(id),
  recipient_id uuid not null references public.users(id),
  body text not null check(length(body) <= 1500),
  photo text,
  has_photo boolean generated always as (photo is not null) stored,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid references public.users(id),
  deletion_reason text,
  check(sender_id <> recipient_id and (length(trim(body)) > 0 or photo is not null))
);

create index if not exists chat_history on public.chat_messages(chat_id, created_at);
create index if not exists chat_unread
  on public.chat_messages(recipient_id, chat_id) where read_at is null and deleted_at is null;

alter table public.complaint_chats enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.complaint_chats, public.chat_messages from public, anon, authenticated;
grant select, insert, update on public.complaint_chats, public.chat_messages to service_role;

-- Opaque, per-user invalidation channels carry no message text or identifiers.
create table if not exists public.inbox_channels (
  user_id uuid primary key references public.users(id),
  topic uuid not null default gen_random_uuid() unique
);

alter table public.inbox_channels enable row level security;
revoke all on public.inbox_channels from public, anon, authenticated;
grant select on public.inbox_channels to service_role;

insert into public.inbox_channels(user_id)
  select id from public.users
  on conflict (user_id) do nothing;

create or replace function public.create_inbox_channel()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.inbox_channels(user_id) values(new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists create_inbox on public.users;
create trigger create_inbox after insert on public.users
  for each row execute function public.create_inbox_channel();

create or replace function public.signal_inbox()
returns trigger language plpgsql security definer set search_path = '' as $$
declare channel text;
begin
  select topic::text into channel from public.inbox_channels where user_id = new.user_id;
  if channel is not null then
    perform realtime.send('{}'::jsonb, 'refresh', channel, false);
  end if;
  return new;
exception when others then
  return new;
end $$;

drop trigger if exists notify_inbox on public.notifications;
create trigger notify_inbox after insert on public.notifications
  for each row execute function public.signal_inbox();

-- Enforce the sender pair inside the transaction, including races with
-- reassignment or closure, and require the first message from an authorised officer.
-- Permits the assigned officer when set, or an authorised department/ward/supervisor/admin
-- officer when the complaint is not yet individually assigned.
create or replace function public.check_chat_participants()
returns trigger language plpgsql set search_path = '' as $$
declare
  officer uuid;
  citizen uuid;
  assigned uuid;
  dept uuid;
  ward uuid;
  authorised boolean;
begin
  select t.officer_id, c.user_id, c.assigned_officer_id, c.department_id, c.ward_id
    into officer, citizen, assigned, dept, ward
  from public.complaint_chats t
  join public.complaints c on c.id = t.complaint_id
  where t.id = new.chat_id and t.closed_at is null and c.deleted_at is null
  for update of t;

  if not found then
    raise exception 'Conversation unavailable';
  end if;

  if assigned is not null then
    authorised := (assigned = officer);
  else
    select exists(
      select 1 from public.users u
      where u.id = officer
        and u.is_active = true
        and u.deleted_at is null
        and (
          u.role = 'admin'
          or (u.role = 'authority' and (
            u.is_supervisor = true
            or (dept is not null and u.department_id = dept)
            or (ward is not null and u.ward_id = ward)
          ))
        )
    ) into authorised;
  end if;

  if not authorised or not (
    (new.sender_id = officer and new.recipient_id = citizen) or
    (new.sender_id = citizen and new.recipient_id = officer and exists(
      select 1 from public.chat_messages where chat_id = new.chat_id and sender_id = officer
    ))
  ) then
    raise exception 'Conversation unavailable';
  end if;

  return new;
end $$;

drop trigger if exists validate_participants on public.chat_messages;
create trigger validate_participants before insert on public.chat_messages
  for each row execute function public.check_chat_participants();

create or replace function public.chat_alert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.complaint_chats set updated_at = now() where id = new.chat_id;
  if tg_op = 'UPDATE' then
    return new;
  end if;
  insert into public.notifications(user_id, complaint_id, type, title, description)
  select new.recipient_id, c.id, 'status', c.complaint_number || ' · Private message',
         'Open the complaint to read your private conversation.'
  from public.complaint_chats t
  join public.complaints c on c.id = t.complaint_id
  where t.id = new.chat_id;
  return new;
end $$;

drop trigger if exists chat_alert on public.chat_messages;
create trigger chat_alert after insert or update of deleted_at on public.chat_messages
  for each row execute function public.chat_alert();

-- Retain originals for verification for 180 days after deletion, then
-- redact content while preserving the tombstone and attribution.
create or replace function public.redact_deleted_communication()
returns void language plpgsql set search_path = '' as $$
begin
  update public.complaint_comments set body = '[expired]', deletion_reason = null
    where deleted_at < now() - interval '180 days' and body <> '[expired]';
  update public.chat_messages set body = '[expired]', photo = null, deletion_reason = null
    where deleted_at < now() - interval '180 days' and (body <> '[expired]' or photo is not null);
end $$;

revoke execute on function public.redact_deleted_communication() from public, anon, authenticated;
grant execute on function public.redact_deleted_communication() to service_role;

do $$ begin
  if exists(select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('civic-retention', '10 3 * * *', 'select public.redact_deleted_communication()');
  end if;
end $$;

commit;
