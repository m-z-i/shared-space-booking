-- Switchable whitelist: open social sign-in while off, purge accounts without an entry when switched on.
-- Requirements: FR-WL-007, FR-WL-008, FR-AUTH-003, FR-ADM-003, BR-026, BR-018
-- ADRs: ADR-0016

alter table public.settings add column whitelist_enabled boolean not null default true;

-- ---------------------------------------------------------------------------
-- Custom Access Token hook                                 ADR-0014, ADR-0016
-- 1. An inactive whitelist entry is always rejected (the list also works as a ban list).
-- 2. No entry is rejected while the whitelist is on, and for e-mail based methods even while it is
--    off (e-mail + password stays whitelist-only). Otherwise the role is `tenant`.
-- 3. Unconfirmed e-mails and e-mail methods while e-mail + password is off: unchanged.
-- ---------------------------------------------------------------------------
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims    jsonb := event -> 'claims';
  v_email     text := lower(btrim(coalesce(v_claims ->> 'email', '')));
  v_method    text := coalesce(event ->> 'authentication_method', '');
  v_email_way boolean := v_method in ('password', 'otp', 'magiclink', 'email/signup', 'recovery', 'invite', 'email_change');
  v_entry     public.allowed_emails;
  v_role      public.app_role;
begin
  select a.* into v_entry from public.allowed_emails a where a.email = v_email;

  if v_entry.email is not null then
    v_role := case when v_entry.active then v_entry.role end;
  elsif not v_email_way
        and not coalesce((select s.whitelist_enabled from public.settings s where s.id), true) then
    v_role := 'tenant';
  end if;

  if v_role is null then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Access is limited to residents of the complex.'
      )
    );
  end if;

  if not exists (
    select 1 from auth.users u
     where u.id = (event ->> 'user_id')::uuid and u.email_confirmed_at is not null
  ) then
    return jsonb_build_object(
      'error', jsonb_build_object('http_code', 403, 'message', 'E-mail address is not confirmed.')
    );
  end if;

  if v_email_way
     and not coalesce((select s.email_password_enabled from public.settings s where s.id), false) then
    return jsonb_build_object(
      'error', jsonb_build_object('http_code', 403, 'message', 'E-mail sign-in is disabled.')
    );
  end if;

  v_claims := jsonb_set(v_claims, '{app_role}', to_jsonb(v_role));
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

-- ---------------------------------------------------------------------------
-- Data access                                              FR-AUTH-003, BR-026
-- With an entry: its active flag. Without one: only while the whitelist is off, and only while the
-- account still exists (a purged user's token stays signed but grants nothing).
-- ---------------------------------------------------------------------------
create or replace function public.is_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select a.active from public.allowed_emails a where a.email = public.current_email()),
    not coalesce((select s.whitelist_enabled from public.settings s where s.id), true)
      and exists (
        select 1 from public.profiles p
         where p.id = auth.uid() and p.email = public.current_email()
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Own account                                               FR-PROF-001, BR-026
-- Without an entry (whitelist off) there is no apartment code and the role is `tenant`.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_account()
returns table (
  id             uuid,
  email          text,
  full_name      text,
  phone          text,
  profile_public boolean,
  locale         text,
  theme          text,
  apartment_code text,
  role           public.app_role
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email, p.full_name, p.phone, p.profile_public, p.locale, p.theme,
         a.apartment_code, coalesce(a.role, 'tenant'::public.app_role)
    from public.profiles p
    left join public.allowed_emails a on a.email = p.email and a.active
   where p.id = auth.uid()
     and p.email = public.current_email()
     and public.is_allowed();
$$;

-- ---------------------------------------------------------------------------
-- Orphan auth users: only while the whitelist is on, otherwise everyone who joined would be
-- deleted overnight.                                                  ADR-0016
-- ---------------------------------------------------------------------------
create or replace function public.cleanup_orphan_users()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if not coalesce((select s.whitelist_enabled from public.settings s where s.id), true) then
    return 0;
  end if;

  delete from auth.users u
   where u.created_at < pg_catalog.now() - interval '24 hours'
     and not exists (
       select 1 from public.allowed_emails a where a.email = lower(btrim(u.email))
     );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Purge on switch-on                                   FR-WL-007, BR-026, BR-018
-- Every account without an active entry: running and future reservations cancelled, account
-- deleted like FR-PROF-004 (profile, push subscriptions, waitlist entries, notifications cascade;
-- past reservations keep no owner), one audit row each, freed time offered to the waitlist.
-- ---------------------------------------------------------------------------
create or replace function public.purge_non_whitelisted()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_users       uuid[];
  v_resources   uuid[];
  v_resource_id uuid;
begin
  select coalesce(array_agg(u.id), '{}')
    into v_users
    from auth.users u
   where not exists (
     select 1 from public.allowed_emails a where a.email = lower(btrim(u.email)) and a.active
   );

  if cardinality(v_users) = 0 then
    return 0;
  end if;

  with cancelled as (
    update public.reservations r
       set status = 'cancelled', cancelled_at = pg_catalog.now(), cancelled_by = auth.uid(),
           cancel_reason = 'whitelist_enabled'
     where r.user_id = any (v_users)
       and r.status in ('booked', 'checked_in')
       and upper(r.period) > pg_catalog.now()
     returning r.resource_id
  ), waiting as (
    select w.resource_id from public.waitlist_entries w where w.user_id = any (v_users)
  )
  select coalesce(array_agg(distinct x.resource_id), '{}')
    into v_resources
    from (select resource_id from cancelled union all select resource_id from waiting) x;

  -- No personal data in the log: the id is all that remains, as with FR-PROF-004.
  insert into public.audit_log (actor_id, action, entity, entity_id, after)
  select auth.uid(), 'account_deleted', 'profiles', u::text, jsonb_build_object('reason', 'whitelist_enabled')
    from unnest(v_users) as u;

  delete from auth.users u where u.id = any (v_users);

  foreach v_resource_id in array v_resources loop
    perform public.offer_waitlist(v_resource_id);
  end loop;

  return cardinality(v_users);
end;
$$;

revoke all on function public.purge_non_whitelisted() from public, anon, authenticated;

create or replace function public.settings_whitelist_switched_on()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.purge_non_whitelisted();
  return null;
end;
$$;

revoke all on function public.settings_whitelist_switched_on() from public, anon, authenticated;

create trigger settings_whitelist_switched_on
  after update of whitelist_enabled on public.settings
  for each row
  when (new.whitelist_enabled and not old.whitelist_enabled)
  execute function public.settings_whitelist_switched_on();

-- ---------------------------------------------------------------------------
-- What switching on would delete (admins only)                           FR-WL-007
-- ---------------------------------------------------------------------------
create or replace function public.whitelist_purge_preview()
returns table (accounts integer, reservations integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  return query
  with affected as (
    select u.id
      from auth.users u
     where not exists (
       select 1 from public.allowed_emails a where a.email = lower(btrim(u.email)) and a.active
     )
  )
  select (select count(*)::integer from affected),
         (select count(*)::integer
            from public.reservations r
           where r.user_id in (select id from affected)
             and r.status in ('booked', 'checked_in')
             and upper(r.period) > pg_catalog.now());
end;
$$;

revoke all on function public.whitelist_purge_preview() from public, anon;
grant execute on function public.whitelist_purge_preview() to authenticated;
