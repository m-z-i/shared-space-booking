-- Optional check-in / end early / lifecycle
-- Requirements: FR-CHK-002, FR-CHK-004, BR-010, NFR-PRIV-002, ADR-0011
begin;
select plan(10);

-- Arrange: reservations around "now" are inserted directly (bypassing booking rules) as postgres.
insert into public.reservations (id, resource_id, user_id, period, exclusive)
values
  ('10000000-0000-4000-8000-000000000001', tests.resource_id('bike-1'), tests.user_id('tenant1@example.com'),
   tstzrange(now() - interval '5 minutes', now() + interval '55 minutes'), true),
  ('10000000-0000-4000-8000-000000000002', tests.resource_id('bike-2'), tests.user_id('tenant2@example.com'),
   tstzrange(now() - interval '5 minutes', now() + interval '25 minutes'), true),
  ('10000000-0000-4000-8000-000000000003', tests.resource_id('treadmill-1'), tests.user_id('tenant1@example.com'),
   tstzrange(now() + interval '2 hours', now() + interval '3 hours'), true),
  ('10000000-0000-4000-8000-000000000004', tests.resource_id('treadmill-2'), tests.user_id('tenant2@example.com'),
   tstzrange(now() - interval '90 minutes', now() - interval '30 minutes'), true);

select tests.authenticate_as('tenant1@example.com');

select throws_ok(
  $$ select public.check_in('10000000-0000-4000-8000-000000000003') $$,
  'SSB22', null, '[BR-010] check-in before the reservation starts is rejected'
);

select throws_ok(
  $$ select public.check_in('10000000-0000-4000-8000-000000000002') $$,
  'SSB20', null, '[FR-CHK-002] cannot check in to another user''s reservation'
);

select lives_ok(
  $$ select public.check_in('10000000-0000-4000-8000-000000000001') $$,
  '[FR-CHK-002] check-in during the reservation succeeds without location'
);

select results_eq(
  $$ select status::text, checked_in_at is not null
       from public.reservations where id = '10000000-0000-4000-8000-000000000001' $$,
  $$ values ('checked_in', true) $$,
  '[FR-CHK-002] check-in records only status and time'
);

select is(
  (select count(*)::integer from information_schema.columns
    where table_schema = 'public' and column_name ~ '(lat|lng|longitude|latitude|geofence|distance|accuracy)'),
  0,
  '[NFR-PRIV-002] no table stores location data'
);

select hasnt_function('public', 'distance_m', '[ADR-0011] geofence distance helper is removed');

select lives_ok(
  $$ select public.check_out('10000000-0000-4000-8000-000000000001') $$,
  '[FR-CHK-004] tenant can end a checked-in reservation early'
);

select is(
  (select status::text from public.reservations where id = '10000000-0000-4000-8000-000000000001'),
  'completed',
  '[FR-CHK-004] ending early completes the reservation'
);

-- Lifecycle: reservation 2 is running without check-in, reservation 4 already ended.
select tests.clear_authentication();
select public.process_reservation_lifecycle();
select is(
  (select status::text from public.reservations where id = '10000000-0000-4000-8000-000000000002'),
  'booked',
  '[BR-010] a running reservation without check-in stays valid (no no-show release)'
);
select is(
  (select status::text from public.reservations where id = '10000000-0000-4000-8000-000000000004'),
  'completed',
  '[BR-010] a reservation completes at its scheduled end without check-in'
);

select * from finish();
rollback;
