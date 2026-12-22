-- Resource model: booking modes, capacity, lead time, season, overlap flags
-- Requirements: FR-RES-001, FR-RES-003, BR-013, BR-014, BR-017, BR-019, BR-020
begin;
select plan(17);

-- BR-014 capacity per booking mode -------------------------------------------
select throws_ok(
  $$ insert into public.resources (key, category, booking_mode, capacity, max_minutes, name)
     values ('x-excl', 'space', 'exclusive', 2, 60, '{"hu":"X"}') $$,
  '23514', null, '[BR-014] an exclusive resource has exactly one place'
);
select throws_ok(
  $$ insert into public.resources (key, category, booking_mode, capacity, max_minutes, name)
     values ('x-eos', 'space', 'exclusive_or_shared', 1, 60, '{"hu":"X"}') $$,
  '23514', null, '[BR-014] exclusive_or_shared needs at least two places'
);
select throws_ok(
  $$ insert into public.resources (key, category, booking_mode, capacity, max_minutes, name)
     values ('x-eos-null', 'space', 'exclusive_or_shared', null, 60, '{"hu":"X"}') $$,
  '23514', null, '[BR-014] exclusive_or_shared cannot be unlimited'
);
select lives_ok(
  $$ insert into public.resources (key, category, booking_mode, capacity, max_minutes, name)
     values ('x-shared-unl', 'outdoor', 'shared', null, 60, '{"hu":"X"}') $$,
  '[BR-014] a shared resource may have unlimited capacity'
);

-- BR-020 season ----------------------------------------------------------------
select throws_ok(
  $$ insert into public.resources (key, category, max_minutes, season_start, name)
     values ('x-season-half', 'outdoor', 60, '05-01', '{"hu":"X"}') $$,
  '23514', null, '[BR-020] season start and end are set together'
);
select throws_ok(
  $$ insert into public.resources (key, category, max_minutes, season_start, season_end, name)
     values ('x-season-bad', 'outdoor', 60, '02-30', '09-30', '{"hu":"X"}') $$,
  '23514', null, '[BR-020] season days must be real calendar days'
);
select lives_ok(
  $$ insert into public.resources (key, category, max_minutes, season_start, season_end, name)
     values ('x-season-ok', 'outdoor', 60, '11-01', '02-28', '{"hu":"X"}') $$,
  '[BR-020] a season may span the turn of the year'
);

-- BR-019 lead time, BR-002 duration --------------------------------------------
select throws_ok(
  $$ insert into public.resources (key, category, max_minutes, lead_minutes, name)
     values ('x-lead', 'space', 60, -5, '{"hu":"X"}') $$,
  '23514', null, '[BR-019] lead time cannot be negative'
);
select throws_ok(
  $$ insert into public.resources (key, category, min_minutes, max_minutes, name)
     values ('x-dur', 'space', 12, 60, '{"hu":"X"}') $$,
  '23514', null, '[BR-002] durations are multiples of 5 minutes'
);
select is(
  (select min_minutes from public.resources where key = 'x-shared-unl'),
  10,
  '[BR-002] minimum duration defaults to 10 minutes'
);

-- Seed matches the catalog ------------------------------------------------------
select results_eq(
  $$ select booking_mode::text, capacity, lead_minutes from public.resources where key = 'sauna' $$,
  $$ values ('exclusive_or_shared', 4, 60) $$,
  '[BR-019] sauna: 4 places, exclusive or shared, 60 min lead time'
);

-- BR-017 party size ----------------------------------------------------------------
select throws_ok(
  $$ insert into public.reservations (resource_id, user_id, period, exclusive, party_size)
     values (tests.resource_id('bike-1'), tests.user_id('tenant1@example.com'),
             tstzrange(tests.local_ts(6, '10:00'), tests.local_ts(6, '10:30')), true, 2) $$,
  '23514', null, '[BR-017] exclusive bookings record no guests'
);

insert into public.reservations (resource_id, user_id, period, exclusive, party_size)
values (tests.resource_id('gym'), tests.user_id('admin@example.com'),
        tstzrange(tests.local_ts(6, '18:00'), tests.local_ts(6, '19:00')), false, 4);

update public.settings set max_future_bookings = 10 where id;
select tests.authenticate_as('tenant1@example.com');
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(6, '18:30'), tests.local_ts(6, '19:00')) $$,
  '[BR-017] a booking fits while the party sizes stay within capacity (4 + 1 = 5)'
);
select tests.clear_authentication();
select tests.authenticate_as('tenant2@example.com');
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(6, '18:00'), tests.local_ts(6, '18:45')) $$,
  'SSB11', null, '[BR-017] party sizes count as places for the capacity check'
);
select tests.clear_authentication();

-- BR-013 overlap exceptions --------------------------------------------------------
update public.resources set season_start = null, season_end = null where key = 'pool';
select tests.authenticate_as('tenant1@example.com');
select public.create_reservation(tests.resource_id('bbq'), tests.local_ts(2, '18:00'), tests.local_ts(2, '20:00'));

select lives_ok(
  $$ select public.create_reservation(tests.resource_id('relax-room'), tests.local_ts(2, '19:00'), tests.local_ts(2, '20:00')) $$,
  '[BR-013] BBQ and relax room may overlap for the same person'
);
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('pool'), tests.local_ts(2, '18:30'), tests.local_ts(2, '19:30')) $$,
  '[BR-013] the pool may overlap any other own reservation'
);
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(2, '18:30'), tests.local_ts(2, '19:00')) $$,
  'SSB13', null, '[BR-013] other resources may not overlap own reservations'
);

select tests.clear_authentication();
select * from finish();
rollback;
