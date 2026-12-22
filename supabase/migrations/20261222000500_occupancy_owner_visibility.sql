-- Availability timeline data: reservations with owner details by profile visibility,
-- maintenance and recurring cleaning windows.
-- Requirements: FR-BOOK-001, FR-PROF-005, FR-CHK-002, BR-009, BR-016, NFR-SEC-002
-- ADRs: ADR-0012
--
-- Profiles stay owner-only under RLS; other tenants' owner details are exposed only here:
-- apartment code always, full name, phone and e-mail only for public profiles. Admins and
-- the owner see everything. Reservation ids are returned only to their owner and admins.

drop function public.get_occupancy(timestamptz, timestamptz, uuid);

create function public.get_occupancy(
  p_from timestamptz,
  p_to timestamptz,
  p_resource_id uuid default null
)
returns table (
  kind                 text,
  resource_id          uuid,
  period               tstzrange,
  reservation_id       uuid,
  is_own               boolean,
  exclusive            boolean,
  party_size           integer,
  checked_in           boolean,
  owner_apartment_code text,
  owner_full_name      text,
  owner_phone          text,
  owner_email          text,
  reason               text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_admin boolean := public.is_admin();
  v_tz    text;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '32 days' then
    raise exception using errcode = 'SSB14', message = 'invalid_range';
  end if;
  select s.timezone into v_tz from public.settings s where s.id;

  return query
    -- Reservations that occupy capacity (FR-BOOK-001, FR-PROF-005)
    select 'reservation'::text,
           r.resource_id,
           r.period,
           case when r.user_id = v_uid or v_admin then r.id end,
           r.user_id = v_uid,
           r.exclusive,
           r.party_size,
           r.status = 'checked_in',
           a.apartment_code,
           case when p.profile_public or r.user_id = v_uid or v_admin then p.full_name end,
           case when p.profile_public or r.user_id = v_uid or v_admin then p.phone end,
           case when p.profile_public or r.user_id = v_uid or v_admin then p.email::text end,
           null::text
      from public.reservations r
      left join public.profiles p on p.id = r.user_id
      left join public.allowed_emails a on a.email = p.email
     where r.status in ('booked', 'checked_in')
       and r.period && tstzrange(p_from, p_to, '[)')
       and (p_resource_id is null or r.resource_id = p_resource_id)

    union all

    -- Maintenance windows with their reason (BR-009)
    select 'maintenance'::text, m.resource_id, m.period, null::uuid, false, true, null::integer, false,
           null::text, null::text, null::text, null::text, m.reason
      from public.maintenance_windows m
     where m.period && tstzrange(p_from, p_to, '[)')
       and (p_resource_id is null or m.resource_id = p_resource_id)

    union all

    -- Recurring cleaning windows, expanded per local day (BR-016)
    select 'cleaning'::text, c.resource_id,
           tstzrange((d.day::date + c.starts_at) at time zone v_tz, (d.day::date + c.ends_at) at time zone v_tz, '[)'),
           null::uuid, false, true, null::integer, false,
           null::text, null::text, null::text, null::text, null::text
      from generate_series(
             (p_from at time zone v_tz)::date::timestamp,
             (p_to at time zone v_tz)::date::timestamp,
             interval '1 day'
           ) as d(day)
      join public.resource_cleaning_windows c
        on c.iso_weekday = extract(isodow from d.day::date)::smallint
     where (p_resource_id is null or c.resource_id = p_resource_id)
       and tstzrange((d.day::date + c.starts_at) at time zone v_tz, (d.day::date + c.ends_at) at time zone v_tz, '[)')
           && tstzrange(p_from, p_to, '[)');
end;
$$;

revoke all on function public.get_occupancy(timestamptz, timestamptz, uuid) from public, anon;
grant execute on function public.get_occupancy(timestamptz, timestamptz, uuid) to authenticated;
