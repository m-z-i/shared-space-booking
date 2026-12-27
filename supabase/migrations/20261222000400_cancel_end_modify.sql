-- Cancel before or during a reservation, end it early, move it; freed time goes to the waitlist.
-- Requirements: FR-BOOK-004, FR-BOOK-005, FR-CHK-004, FR-ADM-002, FR-NOTIF-004, BR-008, BR-018
-- ADRs: ADR-0006, ADR-0012
--
-- SSB24 already_started is now raised only when moving a reservation that has started.

-- ---------------------------------------------------------------------------
-- Lock a reservation after its resource (lock order resource → row, ADR-0006).
-- Tenants reach only their own reservations; admins any when p_admin_ok.
-- ---------------------------------------------------------------------------
create or replace function public.lock_reservation(p_reservation_id uuid, p_admin_ok boolean default false)
returns public.reservations
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_resource_id uuid;
  v_row         public.reservations;
begin
  if v_uid is null or not public.is_allowed() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select r.resource_id into v_resource_id
    from public.reservations r
   where r.id = p_reservation_id
     and (r.user_id = v_uid or (p_admin_ok and public.is_admin()));
  if not found then
    raise exception using errcode = 'SSB20', message = 'not_found';
  end if;

  perform 1 from public.resources where id = v_resource_id for update;
  select * into v_row from public.reservations where id = p_reservation_id for update;
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Cancel reservation                          FR-BOOK-004, FR-ADM-002, BR-008
-- Before or during the reserved period; the unused time is free immediately.
-- ---------------------------------------------------------------------------
create or replace function public.cancel_reservation(p_reservation_id uuid, p_reason text default null)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.reservations := public.lock_reservation(p_reservation_id, true);
begin
  if v_row.status not in ('booked', 'checked_in') or upper(v_row.period) <= pg_catalog.now() then
    raise exception using errcode = 'SSB21', message = 'invalid_state';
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

  -- BR-018: offer the freed time to the waitlist
  perform public.offer_waitlist(v_row.resource_id);
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- End early                                                  FR-CHK-004, BR-008
-- A running reservation, checked in or not, completes now; the rest is free.
-- ---------------------------------------------------------------------------
create or replace function public.check_out(p_reservation_id uuid)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.reservations := public.lock_reservation(p_reservation_id);
begin
  if v_row.status not in ('booked', 'checked_in') or not (v_row.period @> pg_catalog.now()) then
    raise exception using errcode = 'SSB21', message = 'invalid_state';
  end if;

  update public.reservations
     set status = 'completed', ended_at = pg_catalog.now()
   where id = v_row.id
   returning * into v_row;

  update public.notification_outbox
     set status = 'cancelled'
   where reservation_id = v_row.id and status = 'pending';

  perform public.offer_waitlist(v_row.resource_id);
  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- Move or shorten a reservation                                    FR-BOOK-005
-- Same reservation (same id / calendar UID), same resource, party size and mode.
-- Only before it starts. Its own old period never blocks the new one and it
-- counts once for BR-006/BR-007. Reminders follow the new start.
-- ---------------------------------------------------------------------------
create or replace function public.modify_reservation(
  p_reservation_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
)
returns public.reservations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row   public.reservations := public.lock_reservation(p_reservation_id);
  v_range tstzrange;
begin
  if v_row.status <> 'booked' then
    raise exception using errcode = 'SSB21', message = 'invalid_state';
  end if;
  if lower(v_row.period) <= pg_catalog.now() then
    raise exception using errcode = 'SSB24', message = 'already_started';
  end if;
  if p_starts_at is null or p_ends_at is null or p_ends_at <= p_starts_at then
    raise exception using errcode = 'SSB03', message = 'invalid_duration';
  end if;

  v_range := tstzrange(p_starts_at, p_ends_at, '[)');
  perform public.assert_booking_rules(
    v_row.user_id, v_row.resource_id, v_range, v_row.exclusive, v_row.party_size, p_ignore_id => v_row.id
  );

  begin
    update public.reservations set period = v_range, calendar_sequence = calendar_sequence + 1
     where id = v_row.id returning * into v_row;
  exception when exclusion_violation then
    raise exception using errcode = 'SSB10', message = 'slot_taken';
  end;

  -- Reschedule reminder and check-in prompt; the booking confirmation is not repeated.
  delete from public.notification_outbox o
   where o.reservation_id = v_row.id
     and o.template in ('reminder', 'checkin_prompt')
     and o.status in ('pending', 'cancelled');
  perform public.enqueue_reservation_notifications(v_row.id);
  perform public.enqueue_reservation_update(v_row.id);

  perform public.offer_waitlist(v_row.resource_id);
  return v_row;
end;
$$;

revoke all on function public.lock_reservation(uuid, boolean) from public, anon, authenticated;
grant execute on function public.modify_reservation(uuid, timestamptz, timestamptz) to authenticated;
