-- Booking rules: lead time, season, cleaning windows, party size, sauna mode
-- Requirements: FR-BOOK-002, BR-014, BR-016, BR-017, BR-019, BR-020
begin;
select plan(19);

update public.settings set max_future_bookings = 10, max_per_resource_per_day = 1 where id;

-- Test resource open around the clock with a one-day lead time, so the lead-time cases do not
-- depend on the time of day the suite runs at.
insert into public.resources (key, category, booking_mode, capacity, max_minutes, lead_minutes, name)
values ('x-lead', 'space', 'exclusive', 1, 60, 1440, '{"hu":"X"}');
insert into public.resource_opening_hours (resource_id, iso_weekday, opens_at, closes_at)
select tests.resource_id('x-lead'), d, '00:00', '24:00' from generate_series(1, 7) as d;

-- BR-016: cleaning window on bike-2, two days from now, 12:00-12:30
insert into public.resource_cleaning_windows (resource_id, iso_weekday, starts_at, ends_at)
values (tests.resource_id('bike-2'),
        extract(isodow from (now() at time zone 'Europe/Budapest')::date + 2)::smallint, '12:00', '12:30');

-- BR-020: one-day pool seasons around fixed days from now (the turn of the year is handled too)
update public.resources
   set season_start = to_char((now() at time zone 'Europe/Budapest')::date + 10, 'MM-DD'),
       season_end = to_char((now() at time zone 'Europe/Budapest')::date + 10, 'MM-DD')
 where key = 'pool';

select tests.create_tenant('sauna' || n || '@example.com') from generate_series(1, 3) as n;

select tests.authenticate_as('tenant1@example.com');

-- BR-019 lead time -------------------------------------------------------------
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('x-lead'),
       date_trunc('hour', now()) + interval '23 hours', date_trunc('hour', now()) + interval '23 hours 10 minutes') $$,
  'SSB15', null, '[BR-019] a start inside the lead time is rejected'
);
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('x-lead'),
       date_trunc('hour', now()) + interval '25 hours', date_trunc('hour', now()) + interval '25 hours 10 minutes') $$,
  '[BR-019] a start after the lead time is accepted'
);

-- BR-020 season ------------------------------------------------------------------
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('pool'), tests.local_ts(2, '10:00'), tests.local_ts(2, '11:00')) $$,
  'SSB16', null, '[BR-020] a booking outside the season is rejected'
);
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('pool'), tests.local_ts(10, '10:00'), tests.local_ts(10, '11:00')) $$,
  '[BR-020] a booking on the season''s only day is accepted (both days included)'
);

-- BR-016 cleaning windows -------------------------------------------------------------
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(2, '12:15'), tests.local_ts(2, '12:45')) $$,
  'SSB17', null, '[BR-016] a booking overlapping a cleaning window is rejected'
);
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('bike-2'), tests.local_ts(2, '12:30'), tests.local_ts(2, '13:00')) $$,
  '[BR-016] a booking right after the cleaning window is accepted'
);

-- BR-017 party size and BR-014 booking mode --------------------------------------------
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'), 2) $$,
  'SSB18', null, '[BR-017] an exclusive booking cannot bring guests'
);
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'), 0) $$,
  'SSB18', null, '[BR-017] party size is at least 1'
);
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'), 6) $$,
  'SSB11', null, '[BR-017] party size cannot exceed the places of the resource'
);
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'), 1, false) $$,
  'SSB19', null, '[BR-014] an exclusive resource cannot be booked as shared'
);
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('gym'), tests.local_ts(3, '10:00'), tests.local_ts(3, '10:30'), 1, true) $$,
  'SSB19', null, '[BR-014] a shared resource cannot be booked exclusively'
);

-- BR-014 sauna (exclusive_or_shared, 4 places) -----------------------------------------
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('sauna'), tests.local_ts(3, '16:00'), tests.local_ts(3, '17:00'), 3, false) $$,
  '[FR-BOOK-002] sauna booked as shared with 1 + 2 guests'
);
select is(
  (select party_size from public.reservations where user_id = auth.uid() and resource_id = tests.resource_id('sauna')),
  3,
  '[BR-017] the party size is stored'
);
select tests.clear_authentication();

select tests.authenticate_as('sauna1@example.com');
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('sauna'), tests.local_ts(3, '16:30'), tests.local_ts(3, '17:30'), 1, true) $$,
  'SSB10', null, '[BR-014] an exclusive sauna booking cannot overlap a shared one'
);
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('sauna'), tests.local_ts(3, '16:30'), tests.local_ts(3, '17:30'), 1, false) $$,
  '[BR-014] the remaining sauna place can be booked as shared'
);
select tests.clear_authentication();

select tests.authenticate_as('sauna2@example.com');
select throws_ok(
  $$ select public.create_reservation(tests.resource_id('sauna'), tests.local_ts(3, '16:45'), tests.local_ts(3, '17:15'), 1, false) $$,
  'SSB11', null, '[BR-014] a full sauna rejects further shared bookings'
);
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('sauna'), tests.local_ts(3, '18:00'), tests.local_ts(3, '19:00'), 1, true) $$,
  '[BR-014] the sauna can be booked exclusively when free'
);
select tests.clear_authentication();

-- NFR-SEC-002: the rule helpers are internal ---------------------------------------
select tests.authenticate_as('tenant1@example.com');
select throws_ok(
  $$ select public.availability_error(tests.resource_id('gym'), tstzrange(now(), now() + interval '1 hour'), false, 1) $$,
  '42501', null, '[NFR-SEC-002] residents cannot call availability_error directly'
);
select throws_ok(
  $$ select public.assert_booking_rules(auth.uid(), tests.resource_id('gym'),
       tstzrange(now(), now() + interval '1 hour'), false, 1) $$,
  '42501', null, '[NFR-SEC-002] residents cannot call assert_booking_rules directly'
);
select tests.clear_authentication();

select * from finish();
rollback;
