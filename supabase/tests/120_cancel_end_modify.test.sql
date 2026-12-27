-- Cancel during a reservation, end early, move a reservation; freed time goes to the waitlist
-- Requirements: FR-BOOK-004, FR-BOOK-005, FR-BOOK-006, FR-CHK-004, BR-008, BR-018
begin;
select plan(26);

update public.settings set max_future_bookings = 10, max_per_resource_per_day = 1 where id;
select tests.create_tenant(u || '@example.com')
  from unnest(array['cm1', 'cm2', 'cm3', 'cmw']) as u;

-- Arrange: reservations around "now", inserted directly (bypassing booking rules).
insert into public.reservations (id, resource_id, user_id, period, exclusive, status)
values
  ('20000000-0000-4000-8000-000000000001', tests.resource_id('bike-1'), tests.user_id('cm1@example.com'),
   tstzrange(now() - interval '10 minutes', now() + interval '20 minutes'), true, 'booked'),
  ('20000000-0000-4000-8000-000000000002', tests.resource_id('bike-2'), tests.user_id('cm2@example.com'),
   tstzrange(now() - interval '10 minutes', now() + interval '20 minutes'), true, 'checked_in'),
  ('20000000-0000-4000-8000-000000000003', tests.resource_id('treadmill-1'), tests.user_id('cm1@example.com'),
   tstzrange(now() - interval '60 minutes', now() - interval '30 minutes'), true, 'booked'),
  ('20000000-0000-4000-8000-000000000004', tests.resource_id('treadmill-2'), tests.user_id('cm3@example.com'),
   tstzrange(now() - interval '10 minutes', now() + interval '20 minutes'), true, 'booked'),
  ('20000000-0000-4000-8000-000000000005', tests.resource_id('elliptical-1'), tests.user_id('cm3@example.com'),
   tstzrange(now() + interval '2 hours', now() + interval '3 hours'), true, 'booked');

-- FR-BOOK-004 cancel ----------------------------------------------------------------------
select tests.authenticate_as('cm1@example.com');
select throws_ok(
  $$ select public.cancel_reservation('20000000-0000-4000-8000-000000000002', null) $$,
  'SSB20', null, '[FR-BOOK-004] a tenant cannot cancel another tenant''s reservation'
);
select is(
  (select status::text from public.cancel_reservation('20000000-0000-4000-8000-000000000001', null)),
  'cancelled',
  '[BR-008] a tenant can cancel their reservation during its period'
);
select throws_ok(
  $$ select public.cancel_reservation('20000000-0000-4000-8000-000000000003', null) $$,
  'SSB21', null, '[BR-008] a reservation that has ended cannot be cancelled'
);
select tests.clear_authentication();

select tests.authenticate_as('cm2@example.com');
select is(
  (select status::text from public.cancel_reservation('20000000-0000-4000-8000-000000000002', null)),
  'cancelled',
  '[BR-008] a checked-in reservation can be cancelled during its period'
);
select tests.clear_authentication();
select is(
  public.availability_error(tests.resource_id('bike-2'), tstzrange(now(), now() + interval '20 minutes'), true, 1),
  null,
  '[FR-BOOK-004] the unused time is free immediately'
);

-- FR-CHK-004 end early -----------------------------------------------------------------------
select tests.authenticate_as('cm1@example.com');
select throws_ok(
  $$ select public.check_out('20000000-0000-4000-8000-000000000004') $$,
  'SSB20', null, '[FR-CHK-004] a tenant cannot end another tenant''s reservation'
);
select tests.clear_authentication();
select tests.authenticate_as('cm3@example.com');
select throws_ok(
  $$ select public.check_out('20000000-0000-4000-8000-000000000005') $$,
  'SSB21', null, '[FR-CHK-004] a reservation that has not started cannot be ended (cancel it instead)'
);
select results_eq(
  $$ select status::text, ended_at = now()
       from public.check_out('20000000-0000-4000-8000-000000000004') $$,
  $$ values ('completed', true) $$,
  '[FR-CHK-004] a running reservation without check-in can be ended early with its actual end time'
);
select tests.clear_authentication();
select is(
  public.availability_error(tests.resource_id('treadmill-2'), tstzrange(now(), now() + interval '20 minutes'), true, 1),
  null,
  '[FR-CHK-004] the rest of an ended reservation is free immediately'
);

-- BR-018 cancel offers the freed period to the waitlist -------------------------------------------
select tests.authenticate_as('cm2@example.com');
select public.create_reservation(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30'));
select tests.clear_authentication();
select tests.authenticate_as('cmw@example.com');
select public.join_waitlist(tests.resource_id('treadmill-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30'));
select tests.clear_authentication();
select tests.authenticate_as('cm2@example.com');
select public.cancel_reservation(
  (select id from public.reservations where user_id = auth.uid() and resource_id = tests.resource_id('treadmill-1')), null);
select tests.clear_authentication();
select is(
  (select status::text from public.waitlist_entries where user_id = tests.user_id('cmw@example.com')),
  'offered',
  '[BR-018] a cancellation offers the freed period to the waitlist right away'
);

-- FR-BOOK-005 move a reservation ------------------------------------------------------------------
-- cm1 books bike-1 day 3 10:00-10:30; cm2 holds 11:00-11:30; cmw waits for cm1's period.
update public.waitlist_entries set status = 'cancelled' where user_id = tests.user_id('cmw@example.com');
select tests.authenticate_as('cm1@example.com');
select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'));
select tests.clear_authentication();
select tests.authenticate_as('cm2@example.com');
select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(3, '11:00'), tests.local_ts(3, '11:30'));
select tests.clear_authentication();
select tests.authenticate_as('cmw@example.com');
select public.join_waitlist(tests.resource_id('bike-1'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'));
select tests.clear_authentication();

-- With N = 1 the moved reservation still counts once (BR-006).
update public.settings set max_future_bookings = 1 where id;
select tests.authenticate_as('cm1@example.com');
create temporary table moved as
  select id from public.reservations where user_id = auth.uid() and resource_id = tests.resource_id('bike-1')
     and status = 'booked';

select throws_ok(
  $$ select public.modify_reservation((select id from moved), tests.local_ts(3, '11:15'), tests.local_ts(3, '11:45')) $$,
  'SSB10', null, '[FR-BOOK-005] a move into a taken period is rejected'
);
select throws_ok(
  $$ select public.modify_reservation((select id from moved), tests.local_ts(3, '05:00'), tests.local_ts(3, '05:30')) $$,
  'SSB05', null, '[FR-BOOK-005] a move breaking a rule is rejected naming the rule'
);
select is(
  (select lower(period) from public.reservations where id = (select id from moved)),
  tests.local_ts(3, '10:00'),
  '[FR-BOOK-005] a rejected move keeps the original period'
);
select lives_ok(
  $$ select public.modify_reservation((select id from moved), tests.local_ts(3, '10:15'), tests.local_ts(3, '10:45')) $$,
  '[FR-BOOK-005] a move overlapping its own old period is accepted and counts once (BR-006, BR-007)'
);
select results_eq(
  $$ select r.id, lower(r.period), upper(r.period), r.status::text from public.reservations r
      where r.user_id = auth.uid() and r.resource_id = tests.resource_id('bike-1') and r.status = 'booked' $$,
  $$ select (select id from moved), tests.local_ts(3, '10:15'), tests.local_ts(3, '10:45'), 'booked' $$,
  '[FR-BOOK-005] the same reservation holds the new period'
);
select lives_ok(
  $$ select public.modify_reservation((select id from moved), tests.local_ts(3, '12:00'), tests.local_ts(3, '12:20')) $$,
  '[FR-BOOK-005] a reservation can be moved to another free period and shortened'
);
select tests.clear_authentication();
select is(
  (select send_after from public.notification_outbox
    where reservation_id = (select id from moved) and template = 'reminder' and status = 'pending'),
  tests.local_ts(3, '12:00') - interval '30 minutes',
  '[FR-BOOK-005] the reminder follows the new start'
);
select is(
  (select count(*)::integer from public.notification_outbox
    where reservation_id = (select id from moved) and template = 'booking_confirmation'),
  1,
  '[FR-BOOK-005] moving does not send a second booking confirmation'
);
select is(
  (select calendar_sequence from public.reservations where id = (select id from moved)),
  2,
  '[FR-BOOK-006] every move raises the calendar SEQUENCE'
);
select results_eq(
  $$ select channel::text, (payload ->> 'sequence')::integer from public.notification_outbox
      where reservation_id = (select id from moved) and template = 'booking_updated' and status = 'pending' $$,
  $$ values ('email', 2) $$,
  '[FR-BOOK-005] a move queues one calendar update e-mail; a newer move replaces the unsent one'
);
select is(
  (select status::text from public.waitlist_entries
    where user_id = tests.user_id('cmw@example.com') and resource_id = tests.resource_id('bike-1')),
  'offered',
  '[FR-BOOK-005] time freed by a move is offered to the waitlist'
);

select tests.authenticate_as('cm2@example.com');
select throws_ok(
  $$ select public.modify_reservation((select id from moved), tests.local_ts(3, '13:00'), tests.local_ts(3, '13:20')) $$,
  'SSB20', null, '[FR-BOOK-005] another tenant''s reservation cannot be moved'
);
select tests.clear_authentication();

select tests.authenticate_as('cm3@example.com');
select throws_ok(
  $$ select public.modify_reservation('20000000-0000-4000-8000-000000000004', tests.local_ts(3, '13:00'), tests.local_ts(3, '13:20')) $$,
  'SSB21', null, '[FR-BOOK-005] a completed reservation cannot be moved'
);
select tests.clear_authentication();

insert into public.reservations (id, resource_id, user_id, period, exclusive)
values ('20000000-0000-4000-8000-000000000006', tests.resource_id('bike-1'), tests.user_id('cm3@example.com'),
        tstzrange(now() - interval '5 minutes', now() + interval '25 minutes'), true);
select tests.authenticate_as('cm3@example.com');
select throws_ok(
  $$ select public.modify_reservation('20000000-0000-4000-8000-000000000006', tests.local_ts(3, '13:00'), tests.local_ts(3, '13:20')) $$,
  'SSB24', null, '[FR-BOOK-005] a running reservation cannot be moved'
);
select tests.clear_authentication();

-- Admin cancel (FR-ADM-002) still works and notifies the tenant (FR-NOTIF-004)
select tests.authenticate_as('admin@example.com');
select is(
  (select status::text from public.cancel_reservation('20000000-0000-4000-8000-000000000006', 'Repair')),
  'cancelled',
  '[FR-ADM-002] an admin can cancel any running reservation'
);
select tests.clear_authentication();
select is(
  (select count(*)::integer from public.notification_outbox
    where reservation_id = '20000000-0000-4000-8000-000000000006' and template = 'cancelled_by_admin'),
  2,
  '[FR-NOTIF-004] the tenant is notified when an admin cancels'
);

select * from finish();
rollback;
