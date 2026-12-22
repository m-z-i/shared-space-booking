-- Booking rules shared by every reservation write; party size and sauna mode in create_reservation.
-- Requirements: FR-BOOK-002, BR-002..BR-009, BR-013..BR-017, BR-019, BR-020
-- ADRs: ADR-0006, ADR-0012
--
-- New error codes (map to i18n keys errors.SSBnn):
--   SSB15 before_lead_time   SSB16 outside_season   SSB17 cleaning_window
--   SSB18 invalid_party_size SSB19 invalid_booking_mode

-- ---------------------------------------------------------------------------
-- Availability of a period                                     BR-014, BR-017
-- Returns null when the period has room, otherwise the error code to raise:
-- SSB10 for an exclusive conflict, SSB11 when places run out.
-- p_ignore_id leaves one reservation out (its own period when it is moved or extended).
-- ---------------------------------------------------------------------------
create or replace function public.availability_error(
  p_resource_id uuid,
  p_range tstzrange,
  p_exclusive boolean,
  p_party_size integer,
  p_ignore_id uuid default null
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_capacity integer;
  v_used     integer;
begin
  select r.capacity into v_capacity from public.resources r where r.id = p_resource_id;

  -- Exclusive bookings need the period to themselves; shared ones only exclude exclusive bookings.
  if exists (
    select 1 from public.reservations r
     where r.resource_id = p_resource_id
       and r.status in ('booked', 'checked_in')
       and r.period && p_range
       and (p_ignore_id is null or r.id <> p_ignore_id)
       and (p_exclusive or r.exclusive)
  ) then
    return 'SSB10';
  end if;

  if p_exclusive or v_capacity is null then
    return null;
  end if;

  -- Peak use is reached at the start of the period or at the start of an overlapping reservation.
  select coalesce(max(pt.used), 0) into v_used
    from (
      select (
        select coalesce(sum(r2.party_size), 0)
          from public.reservations r2
         where r2.resource_id = p_resource_id
           and r2.status in ('booked', 'checked_in')
           and r2.period @> t.at
           and (p_ignore_id is null or r2.id <> p_ignore_id)
      ) as used
        from (
          select lower(p_range) as at
          union
          select lower(r.period)
            from public.reservations r
           where r.resource_id = p_resource_id
             and r.status in ('booked', 'checked_in')
             and r.period && p_range
             and lower(r.period) > lower(p_range)
             and (p_ignore_id is null or r.id <> p_ignore_id)
        ) t
    ) pt;

  if v_used + p_party_size > v_capacity then
    return 'SSB11';
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rule checks for a reservation period (internal)
-- Raises the first violated rule. Callers lock the resource row first (ADR-0006).
--   p_new_start         BR-003, BR-005, BR-019 apply to the start (false when extending)
--   p_check_limits      BR-006, BR-007 apply (false when extending, BR-023)
--   p_check_availability BR-014 places/exclusivity apply (false when joining a waitlist)
-- ---------------------------------------------------------------------------
create or replace function public.assert_booking_rules(
  p_uid uuid,
  p_resource_id uuid,
  p_range tstzrange,
  p_exclusive boolean,
  p_party_size integer,
  p_ignore_id uuid default null,
  p_new_start boolean default true,
  p_check_limits boolean default true,
  p_check_availability boolean default true
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now         timestamptz := pg_catalog.now();
  v_set         public.settings;
  v_res         public.resources;
  v_hours       public.resource_opening_hours;
  v_starts_at   timestamptz := lower(p_range);
  v_ends_at     timestamptz := upper(p_range);
  v_local_start timestamp;
  v_local_end   timestamp;
  v_day         date;
  v_minutes     integer;
  v_md_start    text;
  v_md_end      text;
  v_count       integer;
  v_error       text;
begin
  select * into v_set from public.settings where id;
  select * into v_res from public.resources where id = p_resource_id;
  if not found or not v_res.active then
    raise exception using errcode = 'SSB01', message = 'resource_unavailable';
  end if;

  if v_starts_at is null or v_ends_at is null or v_ends_at <= v_starts_at then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;

  v_local_start := v_starts_at at time zone v_set.timezone;
  v_local_end := v_ends_at at time zone v_set.timezone;
  v_day := v_local_start::date;
  v_minutes := (extract(epoch from (v_ends_at - v_starts_at)) / 60)::integer;

  -- BR-015: flexible start/end on time steps (local time, whole minutes)
  if date_trunc('minute', v_local_start) <> v_local_start
     or date_trunc('minute', v_local_end) <> v_local_end
     or ((extract(hour from v_local_start) * 60 + extract(minute from v_local_start))::integer % v_set.time_step_minutes) <> 0
     or ((extract(hour from v_local_end) * 60 + extract(minute from v_local_end))::integer % v_set.time_step_minutes) <> 0
  then
    raise exception using errcode = 'SSB02', message = 'invalid_time_step';
  end if;

  -- BR-002: duration
  if v_minutes < v_res.min_minutes or v_minutes > v_res.max_minutes then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;

  -- BR-017 / BR-014: party size and booking mode
  if p_party_size is null or p_party_size < 1 or p_party_size > 100
     or (p_exclusive and p_party_size <> 1)
  then
    raise exception using errcode = 'SSB18', message = 'invalid_party_size';
  end if;
  if p_exclusive is null
     or (v_res.booking_mode = 'exclusive' and not p_exclusive)
     or (v_res.booking_mode = 'shared' and p_exclusive)
  then
    raise exception using errcode = 'SSB19', message = 'invalid_booking_mode';
  end if;
  if v_res.capacity is not null and p_party_size > v_res.capacity then
    raise exception using errcode = 'SSB11', message = 'capacity_reached';
  end if;

  if p_new_start then
    -- BR-019: a lead time replaces the BR-003 grace; BR-003: not in the past (small grace)
    if v_res.lead_minutes > 0 then
      if v_starts_at < v_now + make_interval(mins => v_res.lead_minutes) then
        raise exception using errcode = 'SSB15', message = 'before_lead_time';
      end if;
    elsif v_starts_at < v_now - make_interval(mins => v_set.booking_grace_minutes) then
      raise exception using errcode = 'SSB04', message = 'in_past';
    end if;

    -- BR-005: advance window (calendar days, local)
    if v_day > (v_now at time zone v_set.timezone)::date + v_res.advance_days then
      raise exception using errcode = 'SSB06', message = 'beyond_advance_window';
    end if;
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

  -- BR-020: season (day + month, both days included, may span the turn of the year)
  if v_res.season_start is not null then
    v_md_start := to_char(v_local_start, 'MM-DD');
    v_md_end := to_char(v_local_end - interval '1 microsecond', 'MM-DD');
    if (v_res.season_start <= v_res.season_end
          and not (v_md_start between v_res.season_start and v_res.season_end
                   and v_md_end between v_res.season_start and v_res.season_end))
       or (v_res.season_start > v_res.season_end
          and not ((v_md_start >= v_res.season_start or v_md_start <= v_res.season_end)
                   and (v_md_end >= v_res.season_start or v_md_end <= v_res.season_end)))
    then
      raise exception using errcode = 'SSB16', message = 'outside_season';
    end if;
  end if;

  -- BR-016: recurring cleaning windows of the start day (local)
  if exists (
    select 1 from public.resource_cleaning_windows c
     where c.resource_id = v_res.id
       and c.iso_weekday = extract(isodow from v_local_start)::smallint
       and v_day + c.starts_at < v_local_end
       and v_day + c.ends_at > v_local_start
  ) then
    raise exception using errcode = 'SSB17', message = 'cleaning_window';
  end if;

  -- BR-009: maintenance windows
  if exists (
    select 1 from public.maintenance_windows m
     where m.resource_id = v_res.id and m.period && p_range
  ) then
    raise exception using errcode = 'SSB09', message = 'maintenance';
  end if;

  if p_check_limits then
    -- BR-006: max future bookings
    select count(*) into v_count
      from public.reservations r
     where r.user_id = p_uid and r.status in ('booked', 'checked_in') and upper(r.period) > v_now
       and (p_ignore_id is null or r.id <> p_ignore_id);
    if v_count >= v_set.max_future_bookings then
      raise exception using errcode = 'SSB07', message = 'too_many_future_bookings';
    end if;

    -- BR-007: per resource per local day
    select count(*) into v_count
      from public.reservations r
     where r.user_id = p_uid and r.resource_id = v_res.id
       and r.status in ('booked', 'checked_in', 'completed')
       and (lower(r.period) at time zone v_set.timezone)::date = v_day
       and (p_ignore_id is null or r.id <> p_ignore_id);
    if v_count >= v_set.max_per_resource_per_day then
      raise exception using errcode = 'SSB08', message = 'daily_limit_reached';
    end if;
  end if;

  -- BR-013: no overlapping own bookings, except pairs that both allow parallel booking
  -- (BBQ + relax room) and resources that may overlap anything (pool)
  if exists (
    select 1
      from public.reservations r
      join public.resources o on o.id = r.resource_id
     where r.user_id = p_uid
       and r.status in ('booked', 'checked_in')
       and r.period && p_range
       and (p_ignore_id is null or r.id <> p_ignore_id)
       and not (
         o.id <> v_res.id
         and ((o.allow_parallel_booking and v_res.allow_parallel_booking) or o.overlaps_any or v_res.overlaps_any)
       )
  ) then
    raise exception using errcode = 'SSB13', message = 'overlapping_own_booking';
  end if;

  -- BR-014 / BR-017: exclusivity and places
  if p_check_availability then
    v_error := public.availability_error(v_res.id, p_range, p_exclusive, p_party_size, p_ignore_id);
    if v_error = 'SSB10' then
      raise exception using errcode = 'SSB10', message = 'slot_taken';
    elsif v_error = 'SSB11' then
      raise exception using errcode = 'SSB11', message = 'capacity_reached';
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Create reservation                       FR-BOOK-002, BR-002..BR-009, BR-013..BR-020
-- p_party_size = 1 + guests (BR-017). p_exclusive picks private or shared use for
-- exclusive_or_shared resources (sauna); null follows the resource's mode
-- (exclusive_or_shared without a choice books shared).
-- ---------------------------------------------------------------------------
drop function public.create_reservation(uuid, timestamptz, timestamptz);

create function public.create_reservation(
  p_resource_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_party_size integer default 1,
  p_exclusive boolean default null
)
returns public.reservations
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_res       public.resources;
  v_exclusive boolean;
  v_row       public.reservations;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  -- Serialises concurrent bookings of the same resource (BR-014, ADR-0006).
  select * into v_res from public.resources where id = p_resource_id for update;
  if not found or not v_res.active then
    raise exception using errcode = 'SSB01', message = 'resource_unavailable';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;

  v_exclusive := coalesce(p_exclusive, v_res.booking_mode = 'exclusive');

  perform public.assert_booking_rules(
    v_uid, v_res.id, tstzrange(p_starts_at, p_ends_at, '[)'), v_exclusive, p_party_size
  );

  begin
    insert into public.reservations (resource_id, user_id, period, exclusive, party_size)
    values (v_res.id, v_uid, tstzrange(p_starts_at, p_ends_at, '[)'), v_exclusive, p_party_size)
    returning * into v_row;
  exception when exclusion_violation then
    raise exception using errcode = 'SSB10', message = 'slot_taken';
  end;

  perform public.enqueue_reservation_notifications(v_row.id);
  return v_row;
end;
$$;

revoke all on function public.availability_error(uuid, tstzrange, boolean, integer, uuid) from public, anon, authenticated;
revoke all on function public.assert_booking_rules(uuid, uuid, tstzrange, boolean, integer, uuid, boolean, boolean, boolean)
  from public, anon, authenticated;
grant execute on function public.create_reservation(uuid, timestamptz, timestamptz, integer, boolean) to authenticated;
