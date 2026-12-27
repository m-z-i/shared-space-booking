-- Booking rules
-- Requirements: FR-BOOK-002, FR-BOOK-004, BR-002..BR-009, BR-013..BR-015
begin;
select plan(22);

-- Make limits roomy for this file; individual limits are tested explicitly below.
update public.settings set max_future_bookings = 10, max_per_resource_per_day = 1 where id;

select tests.authenticate_as('tenant1@example.com');

-- Happy path -----------------------------------------------------------------
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(1, '10:00'), tests.local_ts(1, '11:00')) $$,
  '[FR-BOOK-002] tenant can book a free slot'
);

select is(
  (select status::text from public.reservations where user_id = auth.uid() and resource_id = tests.resource_id('bike-1')),
  'booked',
  '[FR-BOOK-002] reservation is stored with status booked'
);

-- Rule violations ------------------------------------------------------------
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(1, '10:12'), tests.local_ts(1, '10:40')) $$,
  'SSB02', null, '[BR-015] start must lie on a 5-minute step'
);

select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(2, '10:00'), tests.local_ts(2, '11:30')) $$,
  'SSB03', null, '[BR-002] duration above maximum is rejected'
);

select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:05')) $$,
  'SSB03', null, '[BR-002] duration below the 10 minute minimum is rejected'
);

select lives_ok(
  $$ select public.create_reservation(tests.resource_id('elliptical-1'), tests.local_ts(5, '10:05'), tests.local_ts(5, '10:20')) $$,
  '[BR-015] flexible start and end on 5-minute steps are accepted'
);

select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(-1, '10:00'), tests.local_ts(-1, '10:30')) $$,
  'SSB04', null, '[BR-003] booking in the past is rejected'
);

select throws_ok(
  $$ select public.create_reservation(tests.resource_id('sauna'), tests.local_ts(2, '05:00'), tests.local_ts(2, '06:30')) $$,
  'SSB05', null, '[BR-004] booking outside opening hours is rejected'
);

-- The relax room closes at midnight (06:00-24:00): a booking may end at 00:00 of the next day.
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('relax-room'), tests.local_ts(3, '23:00'), tests.local_ts(4, '00:00')) $$,
  '[BR-004] a booking may end at a midnight closing time'
);

select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(31, '10:00'), tests.local_ts(31, '10:30')) $$,
  'SSB06', null, '[BR-005] booking beyond the advance window is rejected'
);

select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(1, '15:00'), tests.local_ts(1, '15:30')) $$,
  'SSB08', null, '[BR-007] second booking of the same resource on the same day is rejected'
);

select throws_ok(
  $$ select public.create_reservation(tests.resource_id('treadmill-1'), tests.local_ts(1, '10:30'), tests.local_ts(1, '11:00')) $$,
  'SSB13', null, '[BR-013] overlapping own booking on another resource is rejected'
);

-- BR-014 exclusive: another tenant cannot take the same slot -----------------
select tests.clear_authentication();
select tests.authenticate_as('tenant2@example.com');
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(1, '10:30'), tests.local_ts(1, '11:00')) $$,
  'SSB10', null, '[BR-014] overlapping booking of an exclusive resource is rejected'
);
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(1, '11:00'), tests.local_ts(1, '11:30')) $$,
  '[BR-014] adjacent slot ([) ranges) can be booked'
);

-- BR-009 maintenance ---------------------------------------------------------
select tests.clear_authentication();
insert into public.maintenance_windows (resource_id, period, reason)
values (tests.resource_id('treadmill-2'), tstzrange(tests.local_ts(2, '06:00'), tests.local_ts(2, '22:00')), 'Repair');
select tests.authenticate_as('tenant2@example.com');
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('treadmill-2'), tests.local_ts(2, '12:00'), tests.local_ts(2, '12:30')) $$,
  'SSB09', null, '[BR-009] booking during maintenance is rejected'
);

-- BR-014 shared capacity (gym = 5) -------------------------------------------
select tests.clear_authentication();
select tests.create_tenant('gym' || n || '@example.com') from generate_series(1, 5) as n;

select tests.authenticate_as('gym1@example.com');
select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '18:00'), tests.local_ts(3, '19:00'));
select tests.clear_authentication();
select tests.authenticate_as('gym2@example.com');
select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '18:00'), tests.local_ts(3, '19:00'));
select tests.clear_authentication();
select tests.authenticate_as('gym3@example.com');
select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '18:30'), tests.local_ts(3, '19:30'));
select tests.clear_authentication();
select tests.authenticate_as('gym4@example.com');
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '18:00'), tests.local_ts(3, '19:00')) $$,
  '[BR-014] shared resource accepts bookings below capacity'
);
select tests.clear_authentication();
select tests.authenticate_as('tenant1@example.com');
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '18:30'), tests.local_ts(3, '19:30')) $$,
  '[BR-014] fifth concurrent booking fills the gym'
);
select tests.clear_authentication();
select tests.authenticate_as('gym5@example.com');
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '18:30'), tests.local_ts(3, '19:30')) $$,
  'SSB11', null, '[BR-014] sixth concurrent booking exceeds gym capacity'
);
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '19:30'), tests.local_ts(3, '20:30')) $$,
  '[BR-014] gym is bookable again after the busy slots'
);

-- BR-006 max future bookings -------------------------------------------------
select tests.clear_authentication();
update public.settings set max_future_bookings = 2 where id;
select tests.authenticate_as('tenant1@example.com');
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('elliptical-1'), tests.local_ts(4, '08:00'), tests.local_ts(4, '08:30')) $$,
  'SSB07', null, '[BR-006] exceeding the max number of future bookings is rejected'
);

-- FR-BOOK-004 cancellation ---------------------------------------------------
select lives_ok(
  $$ select public.cancel_reservation(
       (select id from public.reservations where user_id = auth.uid() and resource_id = tests.resource_id('bike-1')),
       null) $$,
  '[FR-BOOK-004] tenant can cancel an own future reservation'
);

-- Outsider -------------------------------------------------------------------
select tests.clear_authentication();
select tests.authenticate_as('outsider@example.com');
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(1, '12:00'), tests.local_ts(1, '12:30')) $$,
  'SSB00', null, '[FR-AUTH-003] non-whitelisted user cannot book'
);

select tests.clear_authentication();
select * from finish();
rollback;
