-- Booking RPCs: occupancy, create/cancel, check-in/out, lifecycle job.
-- Requirements: FR-BOOK-001..004, FR-CHK-002..004, BR-001..014
-- ADRs: ADR-0006, ADR-0007, ADR-0009
--
-- Error codes (map to i18n keys errors.SSBnn):
--   SSB00 not_allowed            SSB01 resource_unavailable    SSB02 invalid_slot
--   SSB03 invalid_duration       SSB04 in_past                 SSB05 outside_opening_hours
--   SSB06 beyond_advance_window  SSB07 too_many_future_bookings SSB08 daily_limit_reached
--   SSB09 maintenance            SSB10 slot_taken              SSB11 capacity_reached
--   SSB12 booking_blocked        SSB13 overlapping_own_booking SSB14 invalid_range
--   SSB20 not_found              SSB21 invalid_state           SSB22 outside_checkin_window
--   SSB23 outside_geofence       SSB24 already_started         SSB30 last_admin

-- ---------------------------------------------------------------------------
-- Geometry helper: great-circle distance in metres (ADR-0007)
-- ---------------------------------------------------------------------------
create or replace function public.distance_m(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
)
returns double precision
language sql
immutable
parallel safe
set search_path = ''
as $$
  select 2 * 6371008.8 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2)
    + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  ));
$$;

-- ---------------------------------------------------------------------------
-- Occupancy (availability without identities)                  FR-BOOK-001
-- ---------------------------------------------------------------------------
create or replace function public.get_occupancy(
  p_from timestamptz,
  p_to timestamptz,
  p_resource_id uuid default null
)
returns table (resource_id uuid, period tstzrange, is_own boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '32 days' then
    raise exception using errcode = 'SSB14', message = 'invalid_range';
  end if;

  return query
    select r.resource_id, r.period, r.user_id = auth.uid()
      from public.reservations r
     where r.status in ('booked', 'checked_in')
       and r.period && tstzrange(p_from, p_to, '[)')
       and (p_resource_id is null or r.resource_id = p_resource_id)
    union all
    select m.resource_id, m.period, false
      from public.maintenance_windows m
     where m.period && tstzrange(p_from, p_to, '[)')
       and (p_resource_id is null or m.resource_id = p_resource_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Notification scheduling (internal)                              ADR-0009
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_reservation_notifications(p_reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r        public.reservations;
  v_res      public.resources;
  v_p        public.profiles;
  v_start    timestamptz;
  v_end      timestamptz;
  v_payload  jsonb;
begin
  select * into v_r from public.reservations where id = p_reservation_id;
  select * into v_res from public.resources where id = v_r.resource_id;
  select * into v_p from public.profiles where id = v_r.user_id;
  if v_p.id is null then
    return;
  end if;

  v_start := lower(v_r.period);
  v_end := upper(v_r.period);
  v_payload := jsonb_build_object('reservationId', v_r.id, 'resourceKey', v_res.key);

  if v_p.notify_email_confirmation then
    insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, dedupe_key)
    values (v_p.id, v_r.id, 'email', 'booking_confirmation', v_payload, 'confirm:' || v_r.id)
    on conflict (dedupe_key) do nothing;
  end if;

  if v_start - make_interval(mins => v_p.reminder_minutes) > pg_catalog.now() then
    if v_p.notify_push then
      insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, send_after, dedupe_key)
      values (v_p.id, v_r.id, 'push', 'reminder', v_payload,
              v_start - make_interval(mins => v_p.reminder_minutes), 'reminder_push:' || v_r.id)
      on conflict (dedupe_key) do nothing;
    end if;
    if v_p.notify_email_reminder then
      insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, send_after, dedupe_key)
      values (v_p.id, v_r.id, 'email', 'reminder', v_payload,
              v_start - make_interval(mins => v_p.reminder_minutes), 'reminder_email:' || v_r.id)
      on conflict (dedupe_key) do nothing;
    end if;
  end if;

  if v_res.requires_checkin and v_p.notify_push then
    insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, send_after, dedupe_key)
    values (v_p.id, v_r.id, 'push', 'checkin_prompt', v_payload, greatest(v_start, pg_catalog.now()),
            'checkin_prompt:' || v_r.id)
    on conflict (dedupe_key) do nothing;

    -- FR-CHK-005: "Still there?" at mid-time for reservations longer than 60 minutes
    if v_end - v_start > interval '60 minutes' then
      insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, send_after, dedupe_key)
      values (v_p.id, v_r.id, 'push', 'still_there', v_payload, v_start + (v_end - v_start) / 2,
              'still_there:' || v_r.id)
      on conflict (dedupe_key) do nothing;
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Create reservation                                 FR-BOOK-002, BR-001..014
-- ---------------------------------------------------------------------------
create or replace function public.create_reservation(
  p_resource_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns public.reservations
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid          uuid := auth.uid();
  v_now          timestamptz := pg_catalog.now();
  v_set          public.settings;
  v_res          public.resources;
  v_hours        public.resource_opening_hours;
  v_range        tstzrange;
  v_local_start  timestamp;
  v_local_end    timestamp;
  v_day          date;
  v_minutes      integer;
  v_slot         interval;
  v_count        integer;
  v_last_noshow  timestamptz;
  v_row          public.reservations;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select * into v_set from public.settings where id;

  -- Serialises concurrent bookings of the same resource (BR-014, ADR-0006).
  select * into v_res from public.resources where id = p_resource_id for update;
  if not found or not v_res.active then
    raise exception using errcode = 'SSB01', message = 'resource_unavailable';
  end if;

  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;

  v_range := tstzrange(p_starts_at, p_ends_at, '[)');
  v_slot := make_interval(mins => v_res.slot_minutes);
  v_local_start := p_starts_at at time zone v_set.timezone;
  v_local_end := p_ends_at at time zone v_set.timezone;
  v_day := v_local_start::date;
  v_minutes := (extract(epoch from (p_ends_at - p_starts_at)) / 60)::integer;

  -- BR-001: slot boundaries (local time, whole minutes)
  if date_trunc('minute', v_local_start) <> v_local_start
     or date_trunc('minute', v_local_end) <> v_local_end
     or ((extract(hour from v_local_start) * 60 + extract(minute from v_local_start))::integer % v_res.slot_minutes) <> 0
     or ((extract(hour from v_local_end) * 60 + extract(minute from v_local_end))::integer % v_res.slot_minutes) <> 0
  then
    raise exception using errcode = 'SSB02', message = 'invalid_slot';
  end if;

  -- BR-002: duration
  if v_minutes < v_res.min_minutes or v_minutes > v_res.max_minutes then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;

  -- BR-003: not in the past (small grace for spontaneous use)
  if p_starts_at < v_now - make_interval(mins => v_set.booking_grace_minutes) then
    raise exception using errcode = 'SSB04', message = 'in_past';
  end if;

  -- BR-004: opening hours of the start day (local)
  select * into v_hours
    from public.resource_opening_hours h
   where h.resource_id = v_res.id and h.iso_weekday = extract(isodow from v_local_start)::smallint;
  if not found
     or v_local_start < v_day + v_hours.opens_at
     or v_local_end > v_day + v_hours.closes_at
  then
    raise exception using errcode = 'SSB05', message = 'outside_opening_hours';
  end if;

  -- BR-005: advance window (calendar days, local)
  if v_day > (v_now at time zone v_set.timezone)::date + v_res.advance_days then
    raise exception using errcode = 'SSB06', message = 'beyond_advance_window';
  end if;

  -- BR-011: no-show penalty
  select max(lower(r.period)) into v_last_noshow
    from public.reservations r
   where r.user_id = v_uid and r.status = 'no_show';
  if v_last_noshow is not null
     and v_last_noshow + make_interval(days => v_set.noshow_block_days) > v_now
     and (select count(*) from public.reservations r
           where r.user_id = v_uid and r.status = 'no_show'
             and lower(r.period) > v_last_noshow - make_interval(days => v_set.noshow_window_days)
         ) >= v_set.noshow_limit
  then
    raise exception using errcode = 'SSB12', message = 'booking_blocked';
  end if;

  -- BR-006: max future bookings
  select count(*) into v_count
    from public.reservations r
   where r.user_id = v_uid and r.status in ('booked', 'checked_in') and upper(r.period) > v_now;
  if v_count >= v_set.max_future_bookings then
    raise exception using errcode = 'SSB07', message = 'too_many_future_bookings';
  end if;

  -- BR-007: per resource per local day
  select count(*) into v_count
    from public.reservations r
   where r.user_id = v_uid and r.resource_id = v_res.id
     and r.status in ('booked', 'checked_in', 'completed')
     and (lower(r.period) at time zone v_set.timezone)::date = v_day;
  if v_count >= v_set.max_per_resource_per_day then
    raise exception using errcode = 'SSB08', message = 'daily_limit_reached';
  end if;

  -- BR-013: no overlapping own bookings (unless both resources allow parallel booking)
  if exists (
    select 1
      from public.reservations r
      join public.resources o on o.id = r.resource_id
     where r.user_id = v_uid
       and r.status in ('booked', 'checked_in')
       and r.period && v_range
       and not (o.allow_parallel_booking and v_res.allow_parallel_booking and o.id <> v_res.id)
  ) then
    raise exception using errcode = 'SSB13', message = 'overlapping_own_booking';
  end if;

  -- BR-009: maintenance windows
  if exists (
    select 1 from public.maintenance_windows m
     where m.resource_id = v_res.id and m.period && v_range
  ) then
    raise exception using errcode = 'SSB09', message = 'maintenance';
  end if;

  -- BR-014: capacity of shared resources (max concurrent reservations per slot)
  if v_res.booking_mode = 'shared' then
    select coalesce(max(x.cnt), 0) into v_count
      from (
        select count(r.id) as cnt
          from generate_series(p_starts_at, p_ends_at - v_slot, v_slot) as s(slot_start)
          left join public.reservations r
            on r.resource_id = v_res.id
           and r.status in ('booked', 'checked_in')
           and r.period && tstzrange(s.slot_start, s.slot_start + v_slot, '[)')
         group by s.slot_start
      ) x;
    if v_count >= v_res.capacity then
      raise exception using errcode = 'SSB11', message = 'capacity_reached';
    end if;
  end if;

  begin
    insert into public.reservations (resource_id, user_id, period, exclusive)
    values (v_res.id, v_uid, v_range, v_res.booking_mode = 'exclusive')
    returning * into v_row;
  exception when exclusion_violation then
    raise exception using errcode = 'SSB10', message = 'slot_taken';
  end;

  perform public.enqueue_reservation_notifications(v_row.id);
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancel reservation                                     FR-BOOK-004, FR-ADM-002
-- ---------------------------------------------------------------------------
create or replace function public.cancel_reservation(p_reservation_id uuid, p_reason text default null)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_is_admin boolean := public.is_admin();
  v_row      public.reservations;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select * into v_row from public.reservations where id = p_reservation_id for update;
  if not found or (v_row.user_id is distinct from v_uid and not v_is_admin) then
    raise exception using errcode = 'SSB20', message = 'not_found';
  end if;
  if v_row.status <> 'booked' then
    raise exception using errcode = 'SSB21', message = 'invalid_state';
  end if;
  -- BR-008: tenants cancel only before the start (admins any time)
  if not v_is_admin and lower(v_row.period) <= pg_catalog.now() then
    raise exception using errcode = 'SSB24', message = 'already_started';
  end if;

  update public.reservations
     set status = 'cancelled', cancelled_at = pg_catalog.now(), cancelled_by = v_uid,
         cancel_reason = left(p_reason, 500)
   where id = v_row.id
   returning * into v_row;

  update public.notification_outbox
     set status = 'cancelled'
   where reservation_id = v_row.id and status = 'pending';

  -- FR-NOTIF-004: tell the tenant when an admin cancelled their reservation
  if v_row.user_id is distinct from v_uid and v_row.user_id is not null then
    insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, critical, dedupe_key)
    values
      (v_row.user_id, v_row.id, 'email', 'cancelled_by_admin',
       jsonb_build_object('reservationId', v_row.id, 'reason', v_row.cancel_reason), true,
       'cancelled_by_admin_email:' || v_row.id),
      (v_row.user_id, v_row.id, 'push', 'cancelled_by_admin',
       jsonb_build_object('reservationId', v_row.id), false,
       'cancelled_by_admin_push:' || v_row.id);

    insert into public.audit_log (actor_id, action, entity, entity_id, before, after)
    values (v_uid, 'admin_cancel', 'reservations', v_row.id::text, null,
            jsonb_build_object('reason', v_row.cancel_reason));
  end if;

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Check-in (location verified server-side, coordinates never stored)  FR-CHK-002
-- ---------------------------------------------------------------------------
create or replace function public.check_in(
  p_reservation_id uuid,
  p_lat double precision default null,
  p_lng double precision default null,
  p_accuracy double precision default null
)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_now      timestamptz := pg_catalog.now();
  v_set      public.settings;
  v_row      public.reservations;
  v_method   public.checkin_method;
  v_inside   boolean;
  v_distance double precision;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select * into v_set from public.settings where id;
  select * into v_row from public.reservations where id = p_reservation_id and user_id = v_uid for update;
  if not found then
    raise exception using errcode = 'SSB20', message = 'not_found';
  end if;
  if v_row.status <> 'booked' then
    raise exception using errcode = 'SSB21', message = 'invalid_state';
  end if;

  -- BR-010: check-in window
  if v_now < lower(v_row.period) - make_interval(mins => v_set.checkin_before_minutes)
     or v_now > lower(v_row.period) + make_interval(mins => v_set.checkin_after_minutes)
  then
    raise exception using errcode = 'SSB22', message = 'outside_checkin_window';
  end if;

  if p_lat is null or p_lng is null or v_set.geofence_lat is null or v_set.geofence_lng is null then
    v_method := 'manual';
  else
    if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
      raise exception using errcode = 'SSB14', message = 'invalid_range';
    end if;
    v_method := 'geofence';
    v_distance := public.distance_m(p_lat, p_lng, v_set.geofence_lat, v_set.geofence_lng);
    v_inside := v_distance - least(greatest(coalesce(p_accuracy, 0), 0), 100) <= v_set.geofence_radius_m;
    if not v_inside then
      raise exception using errcode = 'SSB23', message = 'outside_geofence',
        detail = (round(v_distance / 10) * 10)::integer::text;
    end if;
  end if;

  update public.reservations
     set status = 'checked_in',
         checked_in_at = v_now,
         checkin_method = v_method,
         checkin_inside = v_inside,
         checkin_distance_m = case when v_distance is null then null else (round(v_distance / 10) * 10)::integer end,
         checkin_accuracy_m = case when p_accuracy is null then null else least(round(p_accuracy), 10000)::integer end
   where id = v_row.id
   returning * into v_row;

  update public.notification_outbox
     set status = 'cancelled'
   where reservation_id = v_row.id and status = 'pending' and template in ('checkin_prompt', 'reminder');

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Check-out (early leave releases remaining time)              FR-CHK-004
-- ---------------------------------------------------------------------------
create or replace function public.check_out(p_reservation_id uuid)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.reservations;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select * into v_row from public.reservations where id = p_reservation_id and user_id = v_uid for update;
  if not found then
    raise exception using errcode = 'SSB20', message = 'not_found';
  end if;
  if v_row.status <> 'checked_in' then
    raise exception using errcode = 'SSB21', message = 'invalid_state';
  end if;

  update public.reservations
     set status = 'completed', ended_at = least(pg_catalog.now(), upper(period))
   where id = v_row.id
   returning * into v_row;

  update public.notification_outbox
     set status = 'cancelled'
   where reservation_id = v_row.id and status = 'pending';

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Push subscription upsert                                      FR-NOTIF-005
-- ---------------------------------------------------------------------------
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lifecycle job (pg_cron, every minute)            FR-CHK-003, BR-010, BR-011
-- ---------------------------------------------------------------------------
create or replace function public.process_reservation_lifecycle()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_set   public.settings;
  v_count integer := 0;
  v_n     integer;
begin
  select * into v_set from public.settings where id;

  -- No-shows: check-in window ended without check-in.
  with released as (
    update public.reservations r
       set status = 'no_show', ended_at = pg_catalog.now()
      from public.resources res
     where res.id = r.resource_id
       and res.requires_checkin
       and r.status = 'booked'
       and pg_catalog.now() > lower(r.period) + make_interval(mins => v_set.checkin_after_minutes)
    returning r.id, r.user_id
  ), cancelled as (
    update public.notification_outbox o
       set status = 'cancelled'
      from released
     where o.reservation_id = released.id and o.status = 'pending'
    returning o.id
  )
  insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, dedupe_key)
  select released.user_id, released.id, 'push', 'no_show_released',
         jsonb_build_object('reservationId', released.id), 'no_show:' || released.id
    from released
   where released.user_id is not null
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  -- Completed: end time reached.
  update public.reservations r
     set status = 'completed', ended_at = upper(r.period)
    from public.resources res
   where res.id = r.resource_id
     and upper(r.period) <= pg_catalog.now()
     and (r.status = 'checked_in' or (r.status = 'booked' and not res.requires_checkin));
  get diagnostics v_n = row_count;
  v_count := v_count + v_n;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants (API surface)
-- ---------------------------------------------------------------------------
grant execute on function public.get_occupancy(timestamptz, timestamptz, uuid) to authenticated;
grant execute on function public.create_reservation(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.cancel_reservation(uuid, text) to authenticated;
grant execute on function public.check_in(uuid, double precision, double precision, double precision) to authenticated;
grant execute on function public.check_out(uuid) to authenticated;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.distance_m(double precision, double precision, double precision, double precision) to authenticated;
-- enqueue_reservation_notifications and process_reservation_lifecycle stay internal (no grant).
