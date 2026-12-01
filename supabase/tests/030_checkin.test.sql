-- Check-in / check-out / no-show
-- Requirements: FR-CHK-002, FR-CHK-003, FR-CHK-004, BR-010, NFR-PRIV-002
begin;
select plan(11);

-- Arrange: reservations starting "now" are inserted directly (bypassing slot rules) as postgres.
insert into public.reservations (id, resource_id, user_id, period, exclusive)
values
  ('10000000-0000-4000-8000-000000000001', tests.resource_id('bike-1'), tests.user_id('tenant1@example.com'),
   tstzrange(now() - interval '5 minutes', now() + interval '55 minutes'), true),
  ('10000000-0000-4000-8000-000000000002', tests.resource_id('bike-2'), tests.user_id('tenant2@example.com'),
   tstzrange(now() - interval '5 minutes', now() + interval '25 minutes'), true),
  ('10000000-0000-4000-8000-000000000003', tests.resource_id('treadmill-1'), tests.user_id('tenant1@example.com'),
   tstzrange(now() + interval '2 hours', now() + interval '3 hours'), true),
  ('10000000-0000-4000-8000-000000000004', tests.resource_id('treadmill-2'), tests.user_id('tenant2@example.com'),
   tstzrange(now() - interval '30 minutes', now() + interval '30 minutes'), true);

select tests.authenticate_as('tenant1@example.com');

-- Outside the geofence (~11 km away from 47.0/19.0)
select throws_ok(
  $$ select public.check_in('10000000-0000-4000-8000-000000000001', 47.1, 19.0, 20) $$,
  'SSB23', null, '[FR-CHK-002] check-in outside the geofence is rejected'
);

select throws_ok(
  $$ select public.check_in('10000000-0000-4000-8000-000000000003', 47.0, 19.0, 10) $$,
  'SSB22', null, '[BR-010] check-in before the window opens is rejected'
);

select throws_ok(
  $$ select public.check_in('10000000-0000-4000-8000-000000000002', 47.0, 19.0, 10) $$,
  'SSB20', null, '[FR-CHK-002] cannot check in to another user''s reservation'
);

-- Inside (~50 m from the centre)
select lives_ok(
  $$ select public.check_in('10000000-0000-4000-8000-000000000001', 47.00045, 19.0, 15) $$,
  '[FR-CHK-002] check-in inside the geofence succeeds'
);

select results_eq(
  $$ select status::text, checkin_method::text, checkin_inside, checkin_distance_m
       from public.reservations where id = '10000000-0000-4000-8000-000000000001' $$,
  $$ values ('checked_in', 'geofence', true, 50) $$,
  '[NFR-PRIV-002] only result, method and rounded distance are stored'
);

select is(
  (select count(*)::integer from information_schema.columns
    where table_schema = 'public' and table_name = 'reservations' and column_name ~ '(lat|lng|longitude|latitude)'),
  0,
  '[NFR-PRIV-002] reservations have no coordinate columns'
);

select lives_ok(
  $$ select public.check_out('10000000-0000-4000-8000-000000000001') $$,
  '[FR-CHK-004] tenant can check out early'
);

select is(
  (select status::text from public.reservations where id = '10000000-0000-4000-8000-000000000001'),
  'completed',
  '[FR-CHK-004] early check-out completes the reservation'
);

-- Manual check-in (permission denied)
select tests.clear_authentication();
select tests.authenticate_as('tenant2@example.com');
select is(
  (select checkin_method::text from public.check_in('10000000-0000-4000-8000-000000000002', null, null, null)),
  'manual',
  '[FR-CHK-001] check-in without location is recorded as manual'
);

-- No-show release (reservation 4 started 30 min ago, never checked in)
select tests.clear_authentication();
select public.process_reservation_lifecycle();
select is(
  (select status::text from public.reservations where id = '10000000-0000-4000-8000-000000000004'),
  'no_show',
  '[FR-CHK-003] reservation without check-in becomes no_show after the window'
);
select is(
  (select count(*)::integer from public.notification_outbox
    where reservation_id = '10000000-0000-4000-8000-000000000004' and template = 'no_show_released'),
  1,
  '[FR-CHK-003] user is notified about the release'
);

select * from finish();
rollback;
