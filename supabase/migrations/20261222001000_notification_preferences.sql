-- Notification preferences take effect on reservations that are already booked.
-- Requirements: FR-NOTIF-002, FR-NOTIF-003, FR-NOTIF-006
-- ADRs: ADR-0009, ADR-0013
--
-- Reminders and check-in prompts are queued when a reservation is booked (FR-NOTIF-002/003).
-- When a user turns push off, changes the reminder lead time or turns push back on, the
-- not-yet-sent push notifications of their upcoming reservations are queued again to match.

create or replace function public.requeue_push_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_r   public.reservations;
begin
  -- Unsent reminders and prompts of reservations that have not started yet.
  delete from public.notification_outbox o
   where o.user_id = new.id
     and o.template in ('reminder', 'checkin_prompt')
     and o.status in ('pending', 'cancelled')
     and o.reservation_id in (
           select r.id from public.reservations r
            where r.user_id = new.id and r.status = 'booked' and lower(r.period) > v_now);

  if not new.notify_push then
    return new;
  end if;

  for v_r in
    select * from public.reservations r
     where r.user_id = new.id and r.status = 'booked' and lower(r.period) > v_now
  loop
    if lower(v_r.period) - make_interval(mins => new.reminder_minutes) > v_now then
      insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, send_after, dedupe_key)
      select new.id, v_r.id, 'push', 'reminder',
             jsonb_build_object('reservationId', v_r.id, 'resourceKey', s.key),
             lower(v_r.period) - make_interval(mins => new.reminder_minutes), 'reminder_push:' || v_r.id
        from public.resources s where s.id = v_r.resource_id
      on conflict (dedupe_key) do nothing;
    end if;

    insert into public.notification_outbox (user_id, reservation_id, channel, template, payload, send_after, dedupe_key)
    select new.id, v_r.id, 'push', 'checkin_prompt',
           jsonb_build_object('reservationId', v_r.id, 'resourceKey', s.key),
           lower(v_r.period), 'checkin_prompt:' || v_r.id
      from public.resources s where s.id = v_r.resource_id
    on conflict (dedupe_key) do nothing;
  end loop;

  return new;
end;
$$;

revoke all on function public.requeue_push_notifications() from public, anon, authenticated;

create trigger profiles_requeue_push_notifications
  after update of notify_push, reminder_minutes on public.profiles
  for each row
  when (old.notify_push is distinct from new.notify_push or old.reminder_minutes is distinct from new.reminder_minutes)
  execute function public.requeue_push_notifications();

-- The dispatcher records when a device last received a push (FR-NOTIF-005).
grant update (last_used_at) on public.push_subscriptions to service_role;
