-- Initial schema: tables, helpers, RLS policies, triggers.
-- Requirements: FR-AUTH-003, FR-WL-*, FR-RES-*, FR-BOOK-*, NFR-SEC-002/003, BR-014
-- ADRs: ADR-0005, ADR-0006

-- ---------------------------------------------------------------------------
-- Extensions & secure defaults
-- ---------------------------------------------------------------------------
create extension if not exists btree_gist with schema extensions;

-- New objects in `public` are NOT reachable by API roles unless granted explicitly.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('tenant', 'admin');
create type public.resource_category as enum ('fitness', 'space', 'outdoor');
create type public.booking_mode as enum ('exclusive', 'shared', 'exclusive_or_shared');
create type public.reservation_status as enum ('booked', 'checked_in', 'completed', 'cancelled');
create type public.notification_channel as enum ('email', 'push');
create type public.outbox_status as enum ('pending', 'sending', 'sent', 'failed', 'cancelled');

-- ---------------------------------------------------------------------------
-- Generic trigger: updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Settings (singleton)                                    FR-ADM-003, BR-*
-- ---------------------------------------------------------------------------
create table public.settings (
  id                       boolean primary key default true check (id),
  timezone                 text not null default 'Europe/Budapest',
  time_step_minutes        integer not null default 5 check (time_step_minutes in (1, 5, 10, 15)),
  max_future_bookings      integer not null default 3 check (max_future_bookings between 1 and 50),
  max_per_resource_per_day integer not null default 1 check (max_per_resource_per_day between 1 and 20),
  booking_grace_minutes    integer not null default 10 check (booking_grace_minutes between 0 and 60),
  waitlist_offer_minutes   integer not null default 30 check (waitlist_offer_minutes between 5 and 240),
  email_password_enabled   boolean not null default false,
  email_daily_budget       integer not null default 280 check (email_daily_budget between 0 and 10000),
  updated_at               timestamptz not null default now()
);

insert into public.settings default values;

create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Whitelist                                                 FR-WL-*, FR-AUTH-003
-- ---------------------------------------------------------------------------
create table public.allowed_emails (
  email          text primary key
                 check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  -- <building_letter><floor><apartment_no>, e.g. E23; set by admins before the first sign-in.
  apartment_code text check (apartment_code ~ '^[A-Z][0-9]{2,4}$'),
  label          text check (char_length(label) <= 120),
  role           public.app_role not null default 'tenant',
  active         boolean not null default true,
  note           text check (char_length(note) <= 500),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- FR-WL-001 / OQ-015: mandatory for tenants, optional for admins.
  constraint allowed_emails_apartment_code_chk check (role = 'admin' or apartment_code is not null)
);

create trigger allowed_emails_set_updated_at
  before update on public.allowed_emails
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Authorisation helpers (SECURITY DEFINER to avoid RLS recursion)
-- ---------------------------------------------------------------------------
create or replace function public.current_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(btrim(coalesce(auth.jwt() ->> 'email', '')));
$$;

create or replace function public.is_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.allowed_emails a
    where a.email = public.current_email() and a.active
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.allowed_emails a
    where a.email = public.current_email() and a.active and a.role = 'admin'
  );
$$;

grant execute on function public.is_allowed() to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Profiles                                FR-PROF-001, FR-PROF-005, FR-NOTIF-006
-- Full name is required before using the app (enforced by the first sign-in flow).
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                        uuid primary key references auth.users (id) on delete cascade,
  email                     text not null unique check (email = lower(email)),
  full_name                 text check (char_length(btrim(full_name)) between 1 and 80),
  phone                     text check (phone ~ '^\+?[0-9][0-9 ()/-]{5,24}$'),
  profile_public            boolean not null default false,
  locale                    text not null default 'hu' check (locale in ('hu', 'en', 'de', 'fr', 'es')),
  theme                     text not null default 'system' check (theme in ('light', 'dark', 'system')),
  notify_push               boolean not null default true,
  notify_email_confirmation boolean not null default true,
  reminder_minutes          integer not null default 60 check (reminder_minutes in (15, 30, 60)),
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile for every new auth user (whitelist is enforced at token issuance, ADR-0005).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_locale text := new.raw_user_meta_data ->> 'locale';
begin
  insert into public.profiles (id, email, full_name, locale)
  values (
    new.id,
    lower(btrim(new.email)),
    nullif(btrim(left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 80)), ''),
    case when v_locale in ('hu', 'en', 'de', 'fr', 'es') then v_locale else 'hu' end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Resources                                       FR-RES-*, BR-002..005, BR-015
-- No time blocks: start/end are free on settings.time_step_minutes steps (BR-015).
-- ---------------------------------------------------------------------------
create table public.resources (
  id                     uuid primary key default gen_random_uuid(),
  key                    text not null unique check (key ~ '^[a-z0-9-]{2,40}$'),
  category               public.resource_category not null,
  booking_mode           public.booking_mode not null default 'exclusive',
  capacity               integer default 1 check (capacity between 1 and 1000),
  name                   jsonb not null check (jsonb_typeof(name) = 'object' and name ? 'hu'),
  description            jsonb not null default '{}'::jsonb check (jsonb_typeof(description) = 'object'),
  min_minutes            integer not null default 10,
  max_minutes            integer not null,
  advance_days           integer not null default 30 check (advance_days between 1 and 365),
  lead_minutes           integer not null default 0 check (lead_minutes between 0 and 1440),
  season_start           text,
  season_end             text,
  allow_parallel_booking boolean not null default false,
  overlaps_any           boolean not null default false,
  active                 boolean not null default true,
  sort_order             integer not null default 0,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  -- BR-014: exclusive = 1 place; exclusive_or_shared needs >= 2 places; shared may be unlimited (null).
  constraint resources_capacity_mode_chk check (
    case booking_mode
      when 'exclusive' then coalesce(capacity, 0) = 1
      when 'exclusive_or_shared' then coalesce(capacity, 0) >= 2
      else true
    end
  ),
  -- BR-020: season as MM-DD day + month, both set or both empty (= all year).
  constraint resources_season_chk check (
    (season_start is null) = (season_end is null)
    and (season_start is null or (
      season_start ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      and season_end ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
      and season_start not in ('02-30', '02-31', '04-31', '06-31', '09-31', '11-31')
      and season_end not in ('02-30', '02-31', '04-31', '06-31', '09-31', '11-31')
    ))
  ),
  constraint resources_duration_chk check (
    min_minutes >= 5
    and max_minutes >= min_minutes
    and max_minutes <= 720
    and min_minutes % 5 = 0
    and max_minutes % 5 = 0
  )
);

comment on column public.resources.capacity is
  'BR-014: places; null = unlimited (shared only, no capacity check, no waitlist).';
comment on column public.resources.lead_minutes is
  'BR-019: minimum minutes between booking and start; > 0 replaces the BR-003 grace.';
comment on column public.resources.allow_parallel_booking is
  'BR-013: a person may hold overlapping reservations on two resources if both have this flag.';
comment on column public.resources.overlaps_any is
  'BR-013: own reservations of this resource may overlap reservations of any other resource.';

create trigger resources_set_updated_at
  before update on public.resources
  for each row execute function public.set_updated_at();

create table public.resource_opening_hours (
  resource_id uuid not null references public.resources (id) on delete cascade,
  iso_weekday smallint not null check (iso_weekday between 1 and 7),
  opens_at    time not null,
  closes_at   time not null,
  primary key (resource_id, iso_weekday),
  check (closes_at > opens_at)
);

create table public.maintenance_windows (
  id          uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources (id) on delete cascade,
  period      tstzrange not null check (not isempty(period) and not lower_inf(period) and not upper_inf(period)),
  reason      text check (char_length(reason) <= 500),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now()
);

create index maintenance_windows_resource_period_idx
  on public.maintenance_windows using gist (resource_id, period);

-- Recurring weekly cleaning windows (local time)           FR-RES-006, BR-016
create table public.resource_cleaning_windows (
  id          uuid primary key default gen_random_uuid(),
  resource_id uuid not null references public.resources (id) on delete cascade,
  iso_weekday smallint not null check (iso_weekday between 1 and 7),
  starts_at   time not null,
  ends_at     time not null,
  created_at  timestamptz not null default now(),
  constraint resource_cleaning_windows_time_chk check (ends_at > starts_at)
);

create index resource_cleaning_windows_resource_day_idx
  on public.resource_cleaning_windows (resource_id, iso_weekday);

-- ---------------------------------------------------------------------------
-- Reservations                          FR-BOOK-*, FR-CHK-*, ADR-0006, ADR-0011
-- Check-in is optional and stores only whether/when; no location data (NFR-PRIV-002).
-- ---------------------------------------------------------------------------
create table public.reservations (
  id                 uuid primary key default gen_random_uuid(),
  resource_id        uuid not null references public.resources (id) on delete restrict,
  user_id            uuid references public.profiles (id) on delete set null,
  period             tstzrange not null,
  exclusive          boolean not null,
  -- BR-017: places used = 1 + guests; exclusive bookings record no guests.
  party_size         integer not null default 1 check (party_size between 1 and 100),
  status             public.reservation_status not null default 'booked',
  checked_in_at      timestamptz,
  ended_at           timestamptz,
  cancelled_at       timestamptz,
  cancelled_by       uuid references public.profiles (id) on delete set null,
  cancel_reason      text check (char_length(cancel_reason) <= 500),
  -- RFC 5545 SEQUENCE of the calendar event (FR-BOOK-006): +1 on every change of the period.
  calendar_sequence  integer not null default 0 check (calendar_sequence >= 0),
  created_at         timestamptz not null default now(),
  constraint reservations_period_chk check (
    not isempty(period) and lower_inc(period) and not upper_inc(period)
    and not lower_inf(period) and not upper_inf(period)
  ),
  constraint reservations_party_size_chk check (not exclusive or party_size = 1),
  -- BR-014: exclusive resources can never have overlapping active reservations.
  constraint reservations_no_overlap_excl exclude using gist (resource_id with =, period with &&)
    where (exclusive and status in ('booked', 'checked_in'))
);

create index reservations_resource_period_idx on public.reservations using gist (resource_id, period);
create index reservations_user_start_idx on public.reservations (user_id, (lower(period)));
create index reservations_status_start_idx on public.reservations (status, (lower(period)))
  where status in ('booked', 'checked_in');

-- ---------------------------------------------------------------------------
-- Push subscriptions                                        FR-NOTIF-005
-- ---------------------------------------------------------------------------
create table public.push_subscriptions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  endpoint     text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh       text not null check (char_length(p256dh) <= 200),
  auth         text not null check (char_length(auth) <= 100),
  user_agent   text check (char_length(user_agent) <= 300),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- Notification outbox                                      FR-NOTIF-*, ADR-0009
-- ---------------------------------------------------------------------------
create table public.notification_outbox (
  id             bigint generated always as identity primary key,
  user_id        uuid references public.profiles (id) on delete cascade,
  reservation_id uuid references public.reservations (id) on delete cascade,
  channel        public.notification_channel not null,
  template       text not null check (template ~ '^[a-z_]{2,50}$'),
  payload        jsonb not null default '{}'::jsonb,
  critical       boolean not null default false,
  send_after     timestamptz not null default now(),
  status         public.outbox_status not null default 'pending',
  attempts       integer not null default 0,
  last_error     text,
  sent_at        timestamptz,
  dedupe_key     text unique,
  created_at     timestamptz not null default now()
);

create index notification_outbox_due_idx on public.notification_outbox (send_after) where status = 'pending';
create index notification_outbox_reservation_idx on public.notification_outbox (reservation_id);

-- ---------------------------------------------------------------------------
-- Audit log                                                 FR-ADM-004
-- ---------------------------------------------------------------------------
create table public.audit_log (
  id         bigint generated always as identity primary key,
  actor_id   uuid,
  action     text not null,
  entity     text not null,
  entity_id  text,
  before     jsonb,
  after      jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_created_idx on public.audit_log (created_at desc);

create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
begin
  if tg_op <> 'INSERT' then v_old := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then v_new := to_jsonb(new); end if;

  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(v_new, v_old) ->> (case tg_table_name when 'allowed_emails' then 'email' else 'id' end),
    v_old,
    v_new
  );
  return null;
end;
$$;

create trigger allowed_emails_audit after insert or update or delete on public.allowed_emails
  for each row execute function public.audit_row_change();
create trigger resources_audit after insert or update or delete on public.resources
  for each row execute function public.audit_row_change();
create trigger settings_audit after update on public.settings
  for each row execute function public.audit_row_change();
create trigger maintenance_windows_audit after insert or update or delete on public.maintenance_windows
  for each row execute function public.audit_row_change();
create trigger resource_cleaning_windows_audit after insert or update or delete on public.resource_cleaning_windows
  for each row execute function public.audit_row_change();

-- ---------------------------------------------------------------------------
-- Whitelist integrity                                    FR-WL-004, BR-012
-- ---------------------------------------------------------------------------
create or replace function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_removes_admin boolean;
begin
  if tg_op = 'DELETE' then
    v_removes_admin := old.role = 'admin' and old.active;
  else
    v_removes_admin := old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active);
  end if;

  if v_removes_admin and not exists (
       select 1 from public.allowed_emails a
       where a.email <> old.email and a.role = 'admin' and a.active
     )
  then
    raise exception using errcode = 'SSB30', message = 'last_admin';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger allowed_emails_protect_last_admin
  before update or delete on public.allowed_emails
  for each row execute function public.protect_last_admin();

create or replace function public.revoke_access_on_whitelist_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  if tg_op = 'UPDATE' then
    if new.active or not old.active then
      return null;
    end if;
  end if;

  select p.id into v_user_id from public.profiles p where p.email = old.email;
  if v_user_id is null then
    return null;
  end if;

  update public.reservations r
     set status = 'cancelled', cancelled_at = pg_catalog.now(), cancelled_by = auth.uid(),
         cancel_reason = 'access_removed'
   where r.user_id = v_user_id and r.status = 'booked';

  update public.notification_outbox o
     set status = 'cancelled'
   where o.user_id = v_user_id and o.status = 'pending';

  delete from public.push_subscriptions s where s.user_id = v_user_id;

  insert into public.notification_outbox (user_id, channel, template, critical, dedupe_key)
  values (v_user_id, 'email', 'access_removed', true,
          'access_removed:' || v_user_id || ':' || extract(epoch from pg_catalog.now())::bigint);

  return null;
end;
$$;

create trigger allowed_emails_revoke_access
  after update or delete on public.allowed_emails
  for each row execute function public.revoke_access_on_whitelist_removal();

-- ---------------------------------------------------------------------------
-- Row Level Security                                        NFR-SEC-002
-- ---------------------------------------------------------------------------
alter table public.settings enable row level security;
alter table public.allowed_emails enable row level security;
alter table public.profiles enable row level security;
alter table public.resources enable row level security;
alter table public.resource_opening_hours enable row level security;
alter table public.maintenance_windows enable row level security;
alter table public.resource_cleaning_windows enable row level security;
alter table public.reservations enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_outbox enable row level security;
alter table public.audit_log enable row level security;

revoke all on all tables in schema public from anon, authenticated;

-- settings: everyone allowed can read, admins update
grant select, update on public.settings to authenticated;
create policy settings_select on public.settings for select to authenticated
  using (public.is_allowed());
create policy settings_update on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- allowed_emails: admins only
grant select, insert, update, delete on public.allowed_emails to authenticated;
create policy allowed_emails_admin_all on public.allowed_emails for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- profiles: own row (limited columns) or admin read
grant select on public.profiles to authenticated;
grant update (full_name, phone, profile_public, locale, theme, notify_push,
              notify_email_confirmation, reminder_minutes) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (public.is_allowed() and (id = (select auth.uid()) or public.is_admin()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (public.is_allowed() and id = (select auth.uid()))
  with check (public.is_allowed() and id = (select auth.uid()));

-- resources & opening hours & maintenance: read for allowed users, write for admins
grant select, insert, update, delete on public.resources to authenticated;
create policy resources_select on public.resources for select to authenticated
  using (public.is_allowed() and (active or public.is_admin()));
create policy resources_admin_insert on public.resources for insert to authenticated
  with check (public.is_admin());
create policy resources_admin_update on public.resources for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy resources_admin_delete on public.resources for delete to authenticated
  using (public.is_admin());

grant select, insert, update, delete on public.resource_opening_hours to authenticated;
create policy opening_hours_select on public.resource_opening_hours for select to authenticated
  using (public.is_allowed());
create policy opening_hours_admin_write on public.resource_opening_hours for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.maintenance_windows to authenticated;
create policy maintenance_select on public.maintenance_windows for select to authenticated
  using (public.is_allowed());
create policy maintenance_admin_write on public.maintenance_windows for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.resource_cleaning_windows to authenticated;
create policy cleaning_windows_select on public.resource_cleaning_windows for select to authenticated
  using (public.is_allowed());
create policy cleaning_windows_admin_write on public.resource_cleaning_windows for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- reservations: read own (admins all); writes only through RPC (ADR-0006)
grant select on public.reservations to authenticated;
create policy reservations_select on public.reservations for select to authenticated
  using (public.is_allowed() and (user_id = (select auth.uid()) or public.is_admin()));

-- push subscriptions: own rows; inserts via RPC save_push_subscription
grant select, delete on public.push_subscriptions to authenticated;
create policy push_subscriptions_select_own on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_subscriptions_delete_own on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- notification_outbox: service role only (no policies for API roles)

-- audit log: admins read
grant select on public.audit_log to authenticated;
create policy audit_log_admin_select on public.audit_log for select to authenticated
  using (public.is_admin());
