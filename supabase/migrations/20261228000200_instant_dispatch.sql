-- Instant notification dispatch and debounced calendar update e-mail          ADR-0017
-- Requirements: FR-NOTIF-008, FR-BOOK-008, FR-NOTIF-001, FR-NOTIF-004, FR-BOOK-005, FR-BOOK-010
--
-- Until now the outbox was drained only by the minute pg_cron job (ADR-0013), so a waitlist offer
-- reached the next user 0–60 s after the cancellation. Now an insert of a row that is due at once
-- wakes the dispatcher. pg_net sends the request after the transaction commits, so the Edge
-- Function sees the new rows. The minute job stays for rows that fall due later and for retries.

-- ---------------------------------------------------------------------------
-- Wake the dispatcher for rows due now (once per transaction)
-- ---------------------------------------------------------------------------
create or replace function public.kick_notification_dispatch()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_catalog.current_setting('ssb.dispatch_kicked', true) = 'on' then
    return null;
  end if;
  if not exists (
    select 1 from new_rows n where n.status = 'pending' and n.send_after <= pg_catalog.now()
  ) then
    return null;
  end if;

  perform pg_catalog.set_config('ssb.dispatch_kicked', 'on', true);
  -- A notification must never make a booking fail: on any error the minute job sends it.
  begin
    perform public.dispatch_due_notifications();
  exception when others then
    null;
  end;
  return null;
end;
$$;

revoke all on function public.kick_notification_dispatch() from public, anon, authenticated;

create trigger notification_outbox_kick_dispatch
  after insert on public.notification_outbox
  referencing new table as new_rows
  for each statement
  execute function public.kick_notification_dispatch();

-- ---------------------------------------------------------------------------
-- Calendar update e-mail (internal)              FR-BOOK-005, FR-BOOK-010, FR-BOOK-006
-- Sent 60 s after the last change (owner decision 2026-12-28): changes in a row replace the
-- unsent e-mail and restart the wait, so only the final state is e-mailed.
-- ---------------------------------------------------------------------------
create or replace function public.enqueue_reservation_update(p_reservation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r   public.reservations;
  v_res public.resources;
  v_p   public.profiles;
begin
  select * into v_r from public.reservations where id = p_reservation_id;
  select * into v_res from public.resources where id = v_r.resource_id;
  select * into v_p from public.profiles where id = v_r.user_id;
  if v_p.id is null or not v_p.notify_email_confirmation then
    return;
  end if;

  delete from public.notification_outbox o
   where o.reservation_id = v_r.id and o.template = 'booking_updated' and o.status = 'pending';
  insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, send_after, dedupe_key)
  values (v_p.id, v_r.id, 'email', 'booking_updated',
          jsonb_build_object('reservationId', v_r.id, 'resourceKey', v_res.key, 'sequence', v_r.calendar_sequence),
          pg_catalog.now() + interval '60 seconds',
          'update:' || v_r.id || ':' || v_r.calendar_sequence)
  on conflict (dedupe_key) do nothing;
end;
$$;

revoke all on function public.enqueue_reservation_update(uuid) from public, anon, authenticated;
