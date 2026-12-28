-- Quick start and extend reservation
-- Requirements: FR-BOOK-009, FR-BOOK-010, FR-BOOK-006, BR-021, BR-022, BR-023, BR-024
begin;
select plan(26);

-- "Now" must be bookable whenever the suite runs: use a fixed-offset timezone in which the local
-- time is between 12:00 and 13:00, and test resources that are open around the clock.
update public.settings
   set timezone = case
         when 12 - extract(hour from now() at time zone 'UTC')::integer >= 0
           then 'Etc/GMT-' || (12 - extract(hour from now() at time zone 'UTC')::integer)
         else 'Etc/GMT+' || (extract(hour from now() at time zone 'UTC')::integer - 12)
       end,
       max_future_bookings = 10,
       max_per_resource_per_day = 3
 where id;

-- Current time rounded down to the 5-minute step (whole-hour offset, so UTC rounding is the same).
create function tests.step_now() returns timestamptz language sql stable as $$
  select date_trunc('minute', now()) - make_interval(mins => extract(minute from now())::integer % 5)
$$;

insert into public.resources (key, category, booking_mode, capacity, max_minutes, name)
values ('x-now', 'space', 'exclusive', 1, 60, '{"hu":"X"}'),
       ('x-busy', 'space', 'exclusive', 1, 60, '{"hu":"X"}'),
       ('x-room', 'space', 'shared', 5, 60, '{"hu":"X"}'),
       ('x-close', 'space', 'exclusive', 1, 60, '{"hu":"X"}');
insert into public.resource_opening_hours (resource_id, iso_weekday, opens_at, closes_at)
select r.id, d, '00:00', '24:00'
  from public.resources r, generate_series(1, 7) as d
 where r.key in ('x-now', 'x-busy', 'x-room');
-- x-close closes 15 minutes after the current step
insert into public.resource_opening_hours (resource_id, iso_weekday, opens_at, closes_at)
select tests.resource_id('x-close'), d, '00:00',
       ((tests.step_now() + interval '15 minutes') at time zone (select timezone from public.settings))::time
  from generate_series(1, 7) as d;

select tests.create_tenant('qs' || n || '@example.com') from generate_series(1, 6) as n;

-- Others' reservations, inserted directly: x-busy is taken from now + 20 min,
-- x-room has 4 of 5 places taken from now + 10 min.
insert into public.reservations (resource_id, user_id, period, exclusive, party_size)
values (tests.resource_id('x-busy'), tests.user_id('qs6@example.com'),
        tstzrange(tests.step_now() + interval '20 minutes', tests.step_now() + interval '50 minutes'), true, 1),
       (tests.resource_id('x-room'), tests.user_id('qs6@example.com'),
        tstzrange(tests.step_now() + interval '10 minutes', tests.step_now() + interval '40 minutes'), false, 4);

-- FR-BOOK-009 quick start ------------------------------------------------------------
select tests.authenticate_as('qs1@example.com');
select lives_ok(
  $$ select public.quick_start(tests.resource_id('x-now'), 30) $$,
  '[FR-BOOK-009] a free resource can be started now'
);
select results_eq(
  $$ select lower(period), upper(period) - lower(period), status::text
       from public.reservations where user_id = auth.uid() $$,
  $$ values (tests.step_now(), interval '30 minutes', 'checked_in') $$,
  '[BR-022] quick start begins at the current 5-minute step and lasts the chosen duration'
);
select isnt(
  (select checked_in_at from public.reservations where user_id = auth.uid()),
  null,
  '[FR-BOOK-009] a quick start is checked in at once'
);
select tests.clear_authentication();
-- Checked as the test owner: the outbox is not readable by tenants.
select is(
  (select count(*)::integer from public.notification_outbox o join public.reservations r on r.id = o.reservation_id
    where r.user_id = tests.user_id('qs1@example.com') and o.template in ('checkin_prompt', 'reminder')
      and o.status = 'pending'),
  0,
  '[FR-NOTIF-003] a quick start queues no check-in prompt or reminder'
);

select tests.authenticate_as('qs2@example.com');
select throws_ok(
  $$ select public.quick_start(tests.resource_id('x-busy'), 30) $$,
  'SSB10', null, '[BR-021] quick start is rejected when the resource is reserved before the chosen end'
);
select lives_ok(
  $$ select public.quick_start(tests.resource_id('x-busy'), 20) $$,
  '[BR-021] quick start fits when it ends before the next reservation'
);
select tests.clear_authentication();

select tests.authenticate_as('qs3@example.com');
select throws_ok(
  $$ select public.quick_start(tests.resource_id('x-room'), 30, 2) $$,
  'SSB11', null, '[BR-021] quick start is rejected when places drop below the party size'
);
select lives_ok(
  $$ select public.quick_start(tests.resource_id('x-room'), 30, 1) $$,
  '[BR-021] quick start on a shared resource with enough places'
);
select tests.clear_authentication();

select tests.authenticate_as('qs4@example.com');
select throws_ok(
  $$ select public.quick_start(tests.resource_id('sauna'), 30) $$,
  'SSB25', null, '[BR-024] no quick start for a resource with a lead time'
);
select throws_ok(
  $$ select public.quick_start(tests.resource_id('x-now'), 90) $$,
  'SSB03', null, '[BR-002] quick start duration above the maximum is rejected'
);
select throws_ok(
  $$ select public.quick_start(tests.resource_id('x-close'), 30) $$,
  'SSB05', null, '[BR-004] quick start ending after closing time is rejected'
);
select is(
  (select count(*)::integer from public.reservations where user_id = auth.uid()),
  0,
  '[FR-BOOK-009] a rejected quick start creates no reservation'
);
select tests.clear_authentication();

-- FR-BOOK-010 extend -------------------------------------------------------------------
-- qs1 holds x-now [step, step + 30). qs5 books x-now right after the extension room.
insert into public.reservations (resource_id, user_id, period, exclusive)
values (tests.resource_id('x-now'), tests.user_id('qs5@example.com'),
        tstzrange(tests.step_now() + interval '50 minutes', tests.step_now() + interval '80 minutes'), true);

select tests.authenticate_as('qs5@example.com');
select throws_ok(
  $$ select public.extend_reservation((select id from public.reservations where user_id = auth.uid()), 5) $$,
  'SSB21', null, '[BR-023] a reservation that has not started cannot be extended'
);
select tests.clear_authentication();

select tests.authenticate_as('qs1@example.com');
select lives_ok(
  $$ select public.extend_reservation((select id from public.reservations where user_id = auth.uid()), 15) $$,
  '[FR-BOOK-010] own running reservation can be extended into free time'
);
select is(
  (select upper(period) from public.reservations where user_id = auth.uid()),
  tests.step_now() + interval '45 minutes',
  '[FR-BOOK-010] the end moves later by the chosen duration'
);
select throws_ok(
  $$ select public.extend_reservation((select id from public.reservations where user_id = auth.uid()), 7) $$,
  'SSB02', null, '[BR-015] extensions are made in 5-minute steps'
);
select throws_ok(
  $$ select public.extend_reservation((select id from public.reservations where user_id = auth.uid()), 10) $$,
  'SSB10', null, '[BR-023] extension into another reservation is rejected'
);
select is(
  (select upper(period) from public.reservations where user_id = auth.uid()),
  tests.step_now() + interval '45 minutes',
  '[BR-023] a rejected extension leaves the reservation unchanged'
);
select tests.clear_authentication();
select is(
  (select calendar_sequence from public.reservations where user_id = tests.user_id('qs1@example.com')),
  1,
  '[FR-BOOK-006] an extension raises the calendar SEQUENCE once'
);
select results_eq(
  $$ select o.channel::text, o.status::text, (o.payload ->> 'sequence')::integer
       from public.notification_outbox o join public.reservations r on r.id = o.reservation_id
      where r.user_id = tests.user_id('qs1@example.com') and o.template = 'booking_updated' $$,
  $$ values ('email', 'pending', 1) $$,
  '[FR-BOOK-010] an extension queues the calendar update e-mail with the new SEQUENCE'
);

-- BR-002 cap, BR-006 not counted, BR-013 overlap; qs3 has e-mail confirmations off (FR-NOTIF-006)
update public.settings set max_future_bookings = 1 where id;
update public.profiles set notify_email_confirmation = false where id = tests.user_id('qs3@example.com');
select tests.authenticate_as('qs3@example.com');
select lives_ok(
  $$ select public.extend_reservation((select id from public.reservations where user_id = auth.uid()), 5) $$,
  '[BR-023] an extension is not a new reservation for the BR-006 limit'
);
select throws_ok(
  $$ select public.extend_reservation((select id from public.reservations where user_id = auth.uid()), 50) $$,
  'SSB03', null, '[BR-023] the total duration cannot exceed the maximum (BR-002)'
);
select tests.clear_authentication();
select is(
  (select count(*)::integer from public.notification_outbox o join public.reservations r on r.id = o.reservation_id
    where r.user_id = tests.user_id('qs3@example.com') and o.template = 'booking_updated'),
  0,
  '[FR-NOTIF-006] without e-mail confirmations no calendar update e-mail is queued'
);

select tests.authenticate_as('qs3@example.com');
select throws_ok(
  $$ select public.extend_reservation(
       (select id from public.reservations where resource_id = tests.resource_id('x-busy')
          and user_id = tests.user_id('qs2@example.com')), 5) $$,
  'SSB20', null, '[FR-BOOK-010] another tenant''s reservation cannot be extended'
);
select tests.clear_authentication();

update public.reservations set status = 'cancelled' where user_id = tests.user_id('qs3@example.com');
select tests.authenticate_as('qs3@example.com');
select throws_ok(
  $$ select public.extend_reservation((select id from public.reservations where user_id = auth.uid()), 5) $$,
  'SSB21', null, '[FR-BOOK-010] a cancelled reservation cannot be extended'
);
select tests.clear_authentication();

-- BR-013: qs5 holds x-now from step + 50; a running booking of qs5 on x-room before it cannot be
-- extended into that time.
insert into public.reservations (resource_id, user_id, period, exclusive, party_size)
values (tests.resource_id('x-room'), tests.user_id('qs5@example.com'),
        tstzrange(tests.step_now(), tests.step_now() + interval '50 minutes'), false, 1);
select tests.authenticate_as('qs5@example.com');
select throws_ok(
  $$ select public.extend_reservation(
       (select id from public.reservations where user_id = auth.uid() and resource_id = tests.resource_id('x-room')), 10) $$,
  'SSB13', null, '[BR-023] an extension cannot overlap another own reservation (BR-013)'
);
select tests.clear_authentication();

select * from finish();
rollback;
