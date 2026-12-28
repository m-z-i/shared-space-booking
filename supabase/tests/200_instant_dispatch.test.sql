-- Instant notification dispatch and debounced calendar update e-mail (ADR-0017)
-- Requirements: FR-NOTIF-008, FR-BOOK-008, FR-NOTIF-001, FR-BOOK-005
begin;
select plan(9);

update public.settings set max_future_bookings = 10, max_per_resource_per_day = 5 where id;
select tests.create_tenant(u || '@example.com') from unnest(array['ida', 'idb']) as u;

-- Record dispatcher wake-ups instead of calling pg_net (rolled back with the test).
create table tests.dispatch_kicks (at timestamptz not null default clock_timestamp());
create or replace function public.dispatch_due_notifications()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into tests.dispatch_kicks default values;
  return true;
end;
$$;

create function tests.reset_kicks() returns void language sql as $$
  delete from tests.dispatch_kicks;
  select pg_catalog.set_config('ssb.dispatch_kicked', '', true);
$$;

-- Arrange: ida holds treadmill-1 day 2 10:00–10:30, idb waits for it.
select tests.authenticate_as('ida@example.com');
select public.create_reservation(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30'));
select tests.clear_authentication();
select tests.authenticate_as('idb@example.com');
select public.join_waitlist(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30'));
select tests.clear_authentication();

-- Waitlist offer -------------------------------------------------------------------------------
select tests.reset_kicks();
select tests.authenticate_as('ida@example.com');
select public.cancel_reservation((select id from public.reservations where user_id = auth.uid()), null);
select tests.clear_authentication();

select results_eq(
  $$ select status::text, send_after <= now() from public.notification_outbox
      where user_id = tests.user_id('idb@example.com') and template = 'waitlist_offer' $$,
  $$ values ('pending', true) $$,
  '[FR-NOTIF-008] cancelling queues the waitlist offer as due at once'
);
select is(
  (select count(*)::int from tests.dispatch_kicks),
  1,
  '[FR-NOTIF-008] queuing the offer wakes the dispatcher right away, not at the next minute'
);

-- Once per transaction, only for rows due now ----------------------------------------------------
insert into public.notification_outbox (user_id, channel, template)
values (tests.user_id('idb@example.com'), 'email', 'access_removed');
select is(
  (select count(*)::int from tests.dispatch_kicks),
  1,
  '[FR-NOTIF-001] the dispatcher is woken at most once per transaction'
);

select tests.reset_kicks();
insert into public.notification_outbox (user_id, channel, template, send_after)
values (tests.user_id('idb@example.com'), 'push', 'reminder', now() + interval '1 hour');
insert into public.notification_outbox (user_id, channel, template, status)
values (tests.user_id('idb@example.com'), 'email', 'login_code', 'sent');
select is(
  (select count(*)::int from tests.dispatch_kicks),
  0,
  '[FR-NOTIF-001] rows due later or already sent do not wake the dispatcher'
);

-- A failing wake-up never fails the business transaction ------------------------------------------
create or replace function public.dispatch_due_notifications()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'pg_net unavailable';
end;
$$;
select tests.reset_kicks();
select tests.authenticate_as('ida@example.com');
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(3, '10:00'), tests.local_ts(3, '11:00')) $$,
  '[FR-NOTIF-001] a booking succeeds even if waking the dispatcher fails'
);
select tests.clear_authentication();
select is(
  (select count(*)::int from public.notification_outbox
    where user_id = tests.user_id('ida@example.com') and template = 'booking_confirmation' and status = 'pending'
      and reservation_id = (select id from public.reservations
                             where user_id = tests.user_id('ida@example.com') and status = 'booked')),
  1,
  '[FR-NOTIF-001] the confirmation stays queued for the minute job'
);

-- Debounced calendar update e-mail -----------------------------------------------------------------
select tests.authenticate_as('ida@example.com');
select public.modify_reservation(
  (select id from public.reservations where user_id = auth.uid() and status = 'booked'),
  tests.local_ts(3, '10:15'), tests.local_ts(3, '11:00'));
select public.modify_reservation(
  (select id from public.reservations where user_id = auth.uid() and status = 'booked'),
  tests.local_ts(3, '10:30'), tests.local_ts(3, '11:00'));
select tests.clear_authentication();

select is(
  (select count(*)::int from public.notification_outbox
    where user_id = tests.user_id('ida@example.com') and template = 'booking_updated' and status = 'pending'),
  1,
  '[FR-BOOK-005] changes in a row leave one calendar update e-mail'
);
select is(
  (select send_after from public.notification_outbox
    where user_id = tests.user_id('ida@example.com') and template = 'booking_updated' and status = 'pending'),
  now() + interval '60 seconds',
  '[FR-BOOK-005] the calendar update e-mail waits 60 s after the last change'
);
select is(
  (select (payload ->> 'sequence')::int from public.notification_outbox
    where user_id = tests.user_id('ida@example.com') and template = 'booking_updated' and status = 'pending'),
  (select calendar_sequence from public.reservations
    where user_id = tests.user_id('ida@example.com') and status = 'booked'),
  '[FR-BOOK-005] the remaining e-mail carries the final calendar sequence'
);

select * from finish();
rollback;
