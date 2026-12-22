-- Waitlist: FIFO queue per resource with time-limited offers.
-- Requirements: FR-BOOK-008, FR-NOTIF-008, BR-012, BR-018, NFR-SEC-002
-- ADRs: ADR-0012, ADR-0013
--
-- New error codes (map to i18n keys errors.SSBnn):
--   SSB26 waitlist_not_available  SSB27 waitlist_limit
--   SSB28 offer_not_available     SSB29 waitlist_entry_not_found

create type public.waitlist_status as enum ('waiting', 'offered', 'accepted', 'declined', 'expired', 'cancelled');

-- ---------------------------------------------------------------------------
-- Waitlist entries                                         FR-BOOK-008, BR-018
-- Written only by the SECURITY DEFINER functions below. Deleted once the requested
-- start has passed (privacy, 12-privacy-gdpr.md).
-- ---------------------------------------------------------------------------
create table public.waitlist_entries (
  id               uuid primary key default gen_random_uuid(),
  -- FIFO position (BR-018); strictly increasing even for entries created at the same instant
  queue_no         bigint generated always as identity,
  resource_id      uuid not null references public.resources (id) on delete cascade,
  user_id          uuid not null references public.profiles (id) on delete cascade,
  period           tstzrange not null,
  exclusive        boolean not null,
  party_size       integer not null default 1 check (party_size between 1 and 100),
  status           public.waitlist_status not null default 'waiting',
  offered_at       timestamptz,
  offer_expires_at timestamptz,
  responded_at     timestamptz,
  -- SSBnn code of the rule that made accepting fail (the offer then passes on)
  decline_reason   text check (decline_reason ~ '^SSB[0-9]{2}$'),
  reservation_id   uuid references public.reservations (id) on delete set null,
  created_at       timestamptz not null default now(),
  constraint waitlist_entries_period_chk check (
    not isempty(period) and lower_inc(period) and not upper_inc(period)
    and not lower_inf(period) and not upper_inf(period)
  ),
  constraint waitlist_entries_party_size_chk check (not exclusive or party_size = 1),
  constraint waitlist_entries_offer_chk check (status <> 'offered' or offer_expires_at is not null)
);

create index waitlist_entries_queue_idx on public.waitlist_entries (resource_id, queue_no)
  where status in ('waiting', 'offered');
create index waitlist_entries_user_idx on public.waitlist_entries (user_id);

alter table public.waitlist_entries enable row level security;
revoke all on public.waitlist_entries from anon, authenticated;
grant select on public.waitlist_entries to authenticated;
-- Tenants see only their own entries; admins see all.
create policy waitlist_entries_select on public.waitlist_entries for select to authenticated
  using (public.is_allowed() and (user_id = (select auth.uid()) or public.is_admin()));

-- ---------------------------------------------------------------------------
-- Availability, optionally counting open offers as taken              BR-018
-- Replaces the version from 20261222000100: open offers hold their period
-- while the queue is matched, so one freed place is not offered twice.
-- ---------------------------------------------------------------------------
drop function public.availability_error(uuid, tstzrange, boolean, integer, uuid);

create function public.availability_error(
  p_resource_id uuid,
  p_range tstzrange,
  p_exclusive boolean,
  p_party_size integer,
  p_ignore_id uuid default null,
  p_include_offers boolean default false
)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_capacity integer;
  v_conflict boolean;
  v_used     integer;
begin
  select r.capacity into v_capacity from public.resources r where r.id = p_resource_id;

  with demand as (
    select r.period, r.exclusive, r.party_size
      from public.reservations r
     where r.resource_id = p_resource_id
       and r.status in ('booked', 'checked_in')
       and r.period && p_range
       and (p_ignore_id is null or r.id <> p_ignore_id)
    union all
    select w.period, w.exclusive, w.party_size
      from public.waitlist_entries w
     where p_include_offers
       and w.resource_id = p_resource_id
       and w.status = 'offered'
       and w.period && p_range
  )
  select
    -- Exclusive bookings need the period to themselves; shared ones only exclude exclusive ones.
    exists (select 1 from demand d where p_exclusive or d.exclusive),
    -- Peak use is reached at the start of the period or at the start of an overlapping booking.
    (select coalesce(max(pt.used), 0)
       from (
         select (select coalesce(sum(d2.party_size), 0) from demand d2 where d2.period @> t.at) as used
           from (
             select lower(p_range) as at
             union
             select lower(d.period) from demand d where lower(d.period) > lower(p_range)
           ) t
       ) pt)
    into v_conflict, v_used;

  if v_conflict then
    return 'SSB10';
  end if;
  if not p_exclusive and v_capacity is not null and v_used + p_party_size > v_capacity then
    return 'SSB11';
  end if;
  return null;
end;
$$;

revoke all on function public.availability_error(uuid, tstzrange, boolean, integer, uuid, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Offer matching (internal)                              BR-018, FR-NOTIF-008
-- Walks the waiting entries of a resource in FIFO order and offers each one whose
-- whole period has room (never a part of it). Offers expire after
-- settings.waitlist_offer_minutes, at the latest at the requested start.
-- The offer goes by push, or by e-mail when the user has no push subscription or turned push off.
-- ---------------------------------------------------------------------------
create or replace function public.offer_waitlist(p_resource_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_now     timestamptz := pg_catalog.now();
  v_res     public.resources;
  v_minutes integer;
  v_expires timestamptz;
  v_entry   public.waitlist_entries;
  v_count   integer := 0;
begin
  -- Serialises matching with bookings of the same resource (ADR-0006).
  select * into v_res from public.resources where id = p_resource_id for update;
  if not found or not v_res.active then
    return 0;
  end if;
  select s.waitlist_offer_minutes into v_minutes from public.settings s where s.id;

  for v_entry in
    select * from public.waitlist_entries w
     where w.resource_id = p_resource_id and w.status = 'waiting' and lower(w.period) > v_now
     order by w.queue_no
  loop
    if public.availability_error(p_resource_id, v_entry.period, v_entry.exclusive, v_entry.party_size, null, true) is null then
      v_expires := least(v_now + make_interval(mins => v_minutes), lower(v_entry.period));

      update public.waitlist_entries
         set status = 'offered', offered_at = v_now, offer_expires_at = v_expires
       where id = v_entry.id;

      insert into public.notification_outbox (user_id, channel, template, payload, dedupe_key)
      values (
        v_entry.user_id,
        case when exists (select 1 from public.push_subscriptions s
                            join public.profiles p on p.id = s.user_id
                           where s.user_id = v_entry.user_id and p.notify_push)
             then 'push'::public.notification_channel else 'email'::public.notification_channel end,
        'waitlist_offer',
        jsonb_build_object(
          'entryId', v_entry.id, 'resourceKey', v_res.key,
          'startsAt', lower(v_entry.period), 'endsAt', upper(v_entry.period), 'expiresAt', v_expires
        ),
        'waitlist_offer:' || v_entry.id
      )
      on conflict (dedupe_key) do nothing;

      v_count := v_count + 1;
    end if;
  end loop;

  return v_count;
end;
$$;

-- Withdraw a not-yet-sent offer notification (declined, expired, left).
create or replace function public.cancel_waitlist_notification(p_entry_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notification_outbox
     set status = 'cancelled'
   where dedupe_key = 'waitlist_offer:' || p_entry_id and status = 'pending';
$$;

-- ---------------------------------------------------------------------------
-- Join                                                     FR-BOOK-008, BR-018
-- Only for resources with limited capacity. The period must satisfy every booking
-- rule except free places and the BR-006/BR-007 limits (checked on accepting).
-- At most N active entries per person (N = BR-006 limit).
-- ---------------------------------------------------------------------------
create or replace function public.join_waitlist(
  p_resource_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_party_size integer default 1,
  p_exclusive boolean default null
)
returns public.waitlist_entries
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_res       public.resources;
  v_exclusive boolean;
  v_count     integer;
  v_entry     public.waitlist_entries;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select * into v_res from public.resources where id = p_resource_id for update;
  if not found or not v_res.active then
    raise exception using errcode = 'SSB01', message = 'resource_unavailable';
  end if;
  if v_res.booking_mode = 'shared' and v_res.capacity is null then
    raise exception using errcode = 'SSB26', message = 'waitlist_not_available';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;

  v_exclusive := coalesce(p_exclusive, v_res.booking_mode = 'exclusive');
  perform public.assert_booking_rules(
    v_uid, v_res.id, tstzrange(p_starts_at, p_ends_at, '[)'), v_exclusive, p_party_size,
    p_check_limits => false, p_check_availability => false
  );

  select count(*) into v_count
    from public.waitlist_entries w
   where w.user_id = v_uid and w.status in ('waiting', 'offered');
  if v_count >= (select s.max_future_bookings from public.settings s where s.id) then
    raise exception using errcode = 'SSB27', message = 'waitlist_limit';
  end if;

  insert into public.waitlist_entries (resource_id, user_id, period, exclusive, party_size)
  values (v_res.id, v_uid, tstzrange(p_starts_at, p_ends_at, '[)'), v_exclusive, p_party_size)
  returning * into v_entry;

  -- Room may already exist (e.g. a place freed a moment ago): offer right away.
  perform public.offer_waitlist(v_res.id);

  select * into v_entry from public.waitlist_entries where id = v_entry.id;
  return v_entry;
end;
$$;

-- Own entry, locked after its resource (lock order resource → row, ADR-0006).
create or replace function public.lock_own_waitlist_entry(p_entry_id uuid)
returns public.waitlist_entries
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_resource_id uuid;
  v_entry       public.waitlist_entries;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select w.resource_id into v_resource_id
    from public.waitlist_entries w where w.id = p_entry_id and w.user_id = v_uid;
  if not found then
    raise exception using errcode = 'SSB29', message = 'waitlist_entry_not_found';
  end if;

  perform 1 from public.resources where id = v_resource_id for update;
  select * into v_entry from public.waitlist_entries where id = p_entry_id for update;
  return v_entry;
end;
$$;

-- ---------------------------------------------------------------------------
-- Leave                                                            FR-BOOK-008
-- ---------------------------------------------------------------------------
create or replace function public.leave_waitlist(p_entry_id uuid)
returns public.waitlist_entries
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_entry public.waitlist_entries := public.lock_own_waitlist_entry(p_entry_id);
  v_was_offered boolean := v_entry.status = 'offered';
begin
  if v_entry.status not in ('waiting', 'offered') then
    raise exception using errcode = 'SSB21', message = 'invalid_state';
  end if;

  update public.waitlist_entries
     set status = 'cancelled', responded_at = pg_catalog.now()
   where id = v_entry.id
   returning * into v_entry;
  perform public.cancel_waitlist_notification(v_entry.id);

  if v_was_offered then
    perform public.offer_waitlist(v_entry.resource_id);
  end if;
  return v_entry;
end;
$$;

-- ---------------------------------------------------------------------------
-- Decline                                                    FR-BOOK-008, BR-018
-- ---------------------------------------------------------------------------
create or replace function public.decline_waitlist_offer(p_entry_id uuid)
returns public.waitlist_entries
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_entry public.waitlist_entries := public.lock_own_waitlist_entry(p_entry_id);
begin
  if v_entry.status <> 'offered' then
    raise exception using errcode = 'SSB28', message = 'offer_not_available';
  end if;

  update public.waitlist_entries
     set status = 'declined', responded_at = pg_catalog.now()
   where id = v_entry.id
   returning * into v_entry;
  perform public.cancel_waitlist_notification(v_entry.id);

  perform public.offer_waitlist(v_entry.resource_id);
  return v_entry;
end;
$$;

-- ---------------------------------------------------------------------------
-- Accept                                                     FR-BOOK-008, BR-018
-- Creates the reservation via create_reservation() with every rule applied. When a
-- rule fails, the entry is declined with that rule's code in decline_reason and the
-- offer passes to the next entry; the caller reads status/decline_reason instead of
-- an exception, because the decline must be kept.
-- ---------------------------------------------------------------------------
create or replace function public.accept_waitlist_offer(p_entry_id uuid)
returns public.waitlist_entries
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_entry public.waitlist_entries := public.lock_own_waitlist_entry(p_entry_id);
  v_row   public.reservations;
  v_state text;
begin
  if v_entry.status <> 'offered' or v_entry.offer_expires_at <= pg_catalog.now() then
    raise exception using errcode = 'SSB28', message = 'offer_not_available';
  end if;

  begin
    v_row := public.create_reservation(
      v_entry.resource_id, lower(v_entry.period), upper(v_entry.period), v_entry.party_size, v_entry.exclusive
    );
    update public.waitlist_entries
       set status = 'accepted', responded_at = pg_catalog.now(), reservation_id = v_row.id
     where id = v_entry.id
     returning * into v_entry;
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
    if v_state !~ '^SSB[0-9]{2}$' then
      raise;
    end if;
    update public.waitlist_entries
       set status = 'declined', responded_at = pg_catalog.now(), decline_reason = v_state
     where id = v_entry.id
     returning * into v_entry;
    perform public.offer_waitlist(v_entry.resource_id);
  end;

  perform public.cancel_waitlist_notification(v_entry.id);
  return v_entry;
end;
$$;

-- ---------------------------------------------------------------------------
-- Waitlist job (pg_cron, every minute)                          BR-018, privacy
-- Expires unanswered offers, deletes entries whose requested start has passed and
-- re-runs matching (capacity can also free up by admin changes).
-- ---------------------------------------------------------------------------
create or replace function public.process_waitlist()
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_now         timestamptz := pg_catalog.now();
  v_resource_id uuid;
  v_offers      integer := 0;
begin
  with expired as (
    update public.waitlist_entries w
       set status = 'expired', responded_at = v_now
     where w.status = 'offered' and w.offer_expires_at <= v_now
     returning w.id
  )
  update public.notification_outbox o
     set status = 'cancelled'
    from expired e
   where o.dedupe_key = 'waitlist_offer:' || e.id and o.status = 'pending';

  delete from public.waitlist_entries w where lower(w.period) <= v_now;

  for v_resource_id in
    select distinct w.resource_id from public.waitlist_entries w where w.status = 'waiting'
  loop
    v_offers := v_offers + public.offer_waitlist(v_resource_id);
  end loop;
  return v_offers;
end;
$$;

-- ---------------------------------------------------------------------------
-- Whitelist removal also deletes waitlist entries and offers freed places  BR-012
-- (replaces the version from the initial schema)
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
     where r.user_id = v_user_id and r.status = 'booked'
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
-- Grants and schedule
-- ---------------------------------------------------------------------------
revoke all on function public.offer_waitlist(uuid) from public, anon, authenticated;
revoke all on function public.cancel_waitlist_notification(uuid) from public, anon, authenticated;
revoke all on function public.lock_own_waitlist_entry(uuid) from public, anon, authenticated;
revoke all on function public.process_waitlist() from public, anon, authenticated;
grant execute on function public.join_waitlist(uuid, timestamptz, timestamptz, integer, boolean) to authenticated;
grant execute on function public.leave_waitlist(uuid) to authenticated;
grant execute on function public.accept_waitlist_offer(uuid) to authenticated;
grant execute on function public.decline_waitlist_offer(uuid) to authenticated;

select cron.schedule('waitlist-offers', '* * * * *', 'select public.process_waitlist()');
