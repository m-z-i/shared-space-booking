-- Admin: residents list (whitelist) and resources.
-- Requirements: FR-WL-001, FR-WL-004, FR-WL-006, FR-RES-001, FR-RES-002, FR-RES-003, FR-RES-004,
--               FR-RES-006, FR-NOTIF-004, BR-012, BR-018
-- ADRs: ADR-0006
--
-- Plain edits (whitelist rows, resource rows, cleaning and maintenance windows) go straight to the
-- tables under the admin RLS policies and audit triggers. Only what must be atomic or must reach
-- other users' reservations is an RPC:
--   deactivate_resident      – deactivate, optionally transferring reservations first (BR-012)
--   admin_cancel_reservations – cancel a list of reservations with notification (FR-RES-002/004/006)
--   set_opening_hours         – replace a resource's weekly opening hours in one step (FR-RES-003)
--   reorder_resources         – store a new resource order (FR-RES-001)
--
-- New error codes: SSB31 invalid_transfer_target, SSB32 resident_not_found.

-- ---------------------------------------------------------------------------
-- Whitelist removal cancels running and future reservations      BR-012, FR-WL-001
-- (replaces the waitlist version: running checked-in reservations are cancelled too)
-- ---------------------------------------------------------------------------
create or replace function public.revoke_access_on_whitelist_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id     uuid;
  v_resource_id uuid;
  v_resources   uuid[];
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

  with cancelled as (
    update public.reservations r
       set status = 'cancelled', cancelled_at = pg_catalog.now(), cancelled_by = auth.uid(),
           cancel_reason = 'access_removed'
     where r.user_id = v_user_id
       and r.status in ('booked', 'checked_in')
       and upper(r.period) > pg_catalog.now()
     returning r.resource_id
  ), removed as (
    delete from public.waitlist_entries w where w.user_id = v_user_id returning w.resource_id
  )
  select coalesce(array_agg(distinct x.resource_id), '{}')
    into v_resources
    from (select resource_id from cancelled union all select resource_id from removed) x;

  update public.notification_outbox o
     set status = 'cancelled'
   where o.user_id = v_user_id and o.status = 'pending';

  delete from public.push_subscriptions s where s.user_id = v_user_id;

  insert into public.notification_outbox (user_id, channel, template, critical, dedupe_key)
  values (v_user_id, 'email', 'access_removed', true,
          'access_removed:' || v_user_id || ':' || extract(epoch from pg_catalog.now())::bigint);

  foreach v_resource_id in array v_resources loop
    perform public.offer_waitlist(v_resource_id);
  end loop;

  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Deactivate a resident, optionally transferring reservations     FR-WL-006, BR-012
-- With p_transfer_to, all running and future reservations move to that user first, in the same
-- transaction, so no slot is free in between. Without it they are cancelled by the trigger above.
-- Returns the number of transferred reservations.
-- ---------------------------------------------------------------------------
create or replace function public.deactivate_resident(p_email text, p_transfer_to uuid default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_email   text := lower(btrim(p_email));
  v_user_id uuid;
  v_count   integer := 0;
begin
  if v_uid is null or not public.is_admin() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  perform 1 from public.allowed_emails a where a.email = v_email and a.active for update;
  if not found then
    raise exception using errcode = 'SSB32', message = 'resident_not_found';
  end if;

  select p.id into v_user_id from public.profiles p where p.email = v_email;

  if p_transfer_to is not null then
    -- OQ-018: a different, active user who has signed in at least once.
    if p_transfer_to is not distinct from v_user_id or not exists (
         select 1
           from public.profiles p
           join public.allowed_emails a on a.email = p.email and a.active
          where p.id = p_transfer_to
       )
    then
      raise exception using errcode = 'SSB31', message = 'invalid_transfer_target';
    end if;

    if v_user_id is not null then
      -- Lock order resource → row (ADR-0006).
      perform 1
         from public.resources s
        where s.id in (
                select r.resource_id from public.reservations r
                 where r.user_id = v_user_id and r.status in ('booked', 'checked_in')
                   and upper(r.period) > pg_catalog.now())
        order by s.id
          for update;

      -- BR-012: resource, time and party size stay; BR-006, BR-007 and BR-013 do not apply.
      update public.reservations r
         set user_id = p_transfer_to
       where r.user_id = v_user_id
         and r.status in ('booked', 'checked_in')
         and upper(r.period) > pg_catalog.now();
      get diagnostics v_count = row_count;

      -- Reminders of the old owner do not follow the reservations.
      update public.notification_outbox o
         set status = 'cancelled'
       where o.user_id = v_user_id and o.status = 'pending' and o.reservation_id is not null;

      if v_count > 0 then
        -- FR-NOTIF-004: tell the new owner
        insert into public.notification_outbox (user_id, channel, template, payload, critical, dedupe_key)
        values
          (p_transfer_to, 'email', 'reservations_transferred', jsonb_build_object('count', v_count), true,
           'reservations_transferred_email:' || v_user_id || ':' || p_transfer_to),
          (p_transfer_to, 'push', 'reservations_transferred', jsonb_build_object('count', v_count), false,
           'reservations_transferred_push:' || v_user_id || ':' || p_transfer_to);

        insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
        values (v_uid, 'transfer_reservations', 'allowed_emails', v_email,
                jsonb_build_object('user_id', v_user_id),
                jsonb_build_object('user_id', p_transfer_to, 'count', v_count));
      end if;
    end if;
  end if;

  -- Audit, last-admin protection (SSB30) and the revoke trigger run on this update.
  update public.allowed_emails set active = false where email = v_email;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancel several reservations as admin            FR-RES-002, FR-RES-004, FR-RES-006
-- Each goes through cancel_reservation (owner notified, waitlist offered). Reservations that
-- ended or were cancelled meanwhile are skipped. Returns the number cancelled.
-- ---------------------------------------------------------------------------
create or replace function public.admin_cancel_reservations(p_ids uuid[], p_reason text default null)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_count integer := 0;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  for v_id in
    select r.id
      from public.reservations r
     where r.id = any (p_ids)
       and r.status in ('booked', 'checked_in')
       and upper(r.period) > pg_catalog.now()
     order by r.resource_id, lower(r.period)
  loop
    perform public.cancel_reservation(v_id, p_reason);
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Weekly opening hours, replaced as a whole                        FR-RES-003, BR-004
-- p_hours: [{ "iso_weekday": 1, "opens_at": "06:00", "closes_at": "22:00" }, …]; missing days
-- are closed. Existing reservations stay (FR-RES-001).
-- ---------------------------------------------------------------------------
create or replace function public.set_opening_hours(p_resource_id uuid, p_hours jsonb)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;
  if jsonb_typeof(p_hours) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'hours_must_be_array';
  end if;

  select coalesce(jsonb_agg(to_jsonb(h) - 'resource_id' order by h.iso_weekday), '[]')
    into v_before
    from public.resource_opening_hours h
   where h.resource_id = p_resource_id;

  delete from public.resource_opening_hours h where h.resource_id = p_resource_id;
  insert into public.resource_opening_hours (resource_id, iso_weekday, opens_at, closes_at)
  select p_resource_id, x.iso_weekday, x.opens_at, x.closes_at
    from jsonb_to_recordset(p_hours) as x(iso_weekday smallint, opens_at time, closes_at time);

  -- FR-ADM-004 (the table has no row trigger: one entry per change, not per weekday)
  insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
  values (auth.uid(), 'set_opening_hours', 'resources', p_resource_id::text,
          jsonb_build_object('hours', v_before), jsonb_build_object('hours', p_hours));
end;
$$;

-- ---------------------------------------------------------------------------
-- Resource order                                                       FR-RES-001
-- ---------------------------------------------------------------------------
create or replace function public.reorder_resources(p_ids uuid[])
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  update public.resources s
     set sort_order = o.ord * 10
    from unnest(p_ids) with ordinality as o(id, ord)
   where s.id = o.id and s.sort_order is distinct from o.ord * 10;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------------
revoke all on function public.deactivate_resident(text, uuid) from public, anon;
revoke all on function public.admin_cancel_reservations(uuid[], text) from public, anon;
revoke all on function public.set_opening_hours(uuid, jsonb) from public, anon;
revoke all on function public.reorder_resources(uuid[]) from public, anon;
grant execute on function public.deactivate_resident(text, uuid) to authenticated;
grant execute on function public.admin_cancel_reservations(uuid[], text) to authenticated;
grant execute on function public.set_opening_hours(uuid, jsonb) to authenticated;
grant execute on function public.reorder_resources(uuid[]) to authenticated;
