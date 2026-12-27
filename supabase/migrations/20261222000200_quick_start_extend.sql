-- Quick start ("Start now") and extending a reservation.
-- Requirements: FR-BOOK-009, FR-BOOK-010, BR-021, BR-022, BR-023, BR-024
-- ADRs: ADR-0006, ADR-0012
--
-- New error code: SSB25 quick_start_unavailable (resource has a lead time, BR-024)

-- ---------------------------------------------------------------------------
-- Quick start                                     FR-BOOK-009, BR-021, BR-022, BR-024
-- Starts at the database's current time rounded down to the time step, so the
-- client clock never matters. All booking rules apply via create_reservation().
-- The reservation is checked in at once (FR-BOOK-009, BR-010).
-- ---------------------------------------------------------------------------
create or replace function public.quick_start(
  p_resource_id uuid,
  p_minutes integer,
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
  v_set   public.settings;
  v_res   public.resources;
  v_local timestamp;
  v_start timestamptz;
  v_row   public.reservations;
begin
  if auth.uid() is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select * into v_set from public.settings where id;
  select * into v_res from public.resources where id = p_resource_id;
  if not found or not v_res.active then
    raise exception using errcode = 'SSB01', message = 'resource_unavailable';
  end if;

  -- BR-024: no quick start where a lead time exists for preparation (sauna)
  if v_res.lead_minutes > 0 then
    raise exception using errcode = 'SSB25', message = 'quick_start_unavailable';
  end if;
  if p_minutes is null or p_minutes <= 0 then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;

  -- BR-022: round the local time down to the time step (at most step - 1 minutes in the past)
  v_local := date_trunc('minute', pg_catalog.now() at time zone v_set.timezone);
  v_local := v_local - make_interval(
    mins => ((extract(hour from v_local) * 60 + extract(minute from v_local))::integer % v_set.time_step_minutes)
  );
  v_start := v_local at time zone v_set.timezone;

  -- BR-021: the whole period must be free; every other rule applies as for any booking
  v_row := public.create_reservation(
    p_resource_id, v_start, v_start + make_interval(mins => p_minutes), p_party_size, p_exclusive
  );

  -- FR-BOOK-009, BR-010: the tenant is at the resource, so a quick start is checked in at once
  -- and needs no reminder or check-in prompt (FR-NOTIF-003).
  update public.reservations
     set status = 'checked_in', checked_in_at = pg_catalog.now()
   where id = v_row.id
   returning * into v_row;

  update public.notification_outbox
     set status = 'cancelled'
   where reservation_id = v_row.id and status = 'pending' and template in ('checkin_prompt', 'reminder');

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Extend reservation                                         FR-BOOK-010, BR-023
-- Moves the end of a running reservation later; resource, start, party size and mode stay the same.
-- Not a new reservation for BR-006/BR-007; the total stays within BR-002.
-- ---------------------------------------------------------------------------
create or replace function public.extend_reservation(p_reservation_id uuid, p_minutes integer)
returns public.reservations
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_step        integer;
  v_resource_id uuid;
  v_row         public.reservations;
  v_range       tstzrange;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select r.resource_id into v_resource_id
    from public.reservations r where r.id = p_reservation_id and r.user_id = v_uid;
  if not found then
    raise exception using errcode = 'SSB20', message = 'not_found';
  end if;

  -- Lock order resource → reservation, as in every reservation write (ADR-0006).
  perform 1 from public.resources where id = v_resource_id for update;
  select * into v_row from public.reservations where id = p_reservation_id for update;

  -- BR-023: only a running reservation (started, not ended); an upcoming one is changed instead.
  if v_row.status not in ('booked', 'checked_in')
     or lower(v_row.period) > pg_catalog.now()
     or upper(v_row.period) <= pg_catalog.now() then
    raise exception using errcode = 'SSB21', message = 'invalid_state';
  end if;

  select s.time_step_minutes into v_step from public.settings s where s.id;
  if p_minutes is null or p_minutes <= 0 then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;
  if p_minutes % v_step <> 0 then
    raise exception using errcode = 'SSB02', message = 'invalid_time_step';
  end if;

  v_range := tstzrange(lower(v_row.period), upper(v_row.period) + make_interval(mins => p_minutes), '[)');

  perform public.assert_booking_rules(
    v_uid, v_resource_id, v_range, v_row.exclusive, v_row.party_size,
    p_ignore_id => v_row.id, p_new_start => false, p_check_limits => false
  );

  begin
    update public.reservations set period = v_range, calendar_sequence = calendar_sequence + 1
     where id = v_row.id returning * into v_row;
  exception when exclusion_violation then
    raise exception using errcode = 'SSB10', message = 'slot_taken';
  end;

  perform public.enqueue_reservation_update(v_row.id);
  return v_row;
end;
$$;

grant execute on function public.quick_start(uuid, integer, integer, boolean) to authenticated;
grant execute on function public.extend_reservation(uuid, integer) to authenticated;
