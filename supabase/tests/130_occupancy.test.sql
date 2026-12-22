-- Availability timeline: owner visibility, check-in state, maintenance and cleaning windows
-- Requirements: FR-BOOK-001, FR-PROF-005, FR-CHK-002, BR-009, BR-016, NFR-SEC-002
begin;
select plan(13);

update public.settings set max_future_bookings = 10 where id;
update public.profiles set full_name = 'Tenant One', phone = '+36 1 111 1111', profile_public = false
 where email = 'tenant1@example.com';
update public.profiles set full_name = 'Tenant Two', phone = '+36 1 222 2222', profile_public = true
 where email = 'tenant2@example.com';

-- Day 2: tenant1 on bike-1 10:00-10:30, tenant2 on gym 10:00-11:00 with 2 guests,
-- tenant2 checked in on bike-2 today (inserted), maintenance and cleaning on bike-1.
select tests.authenticate_as('tenant1@example.com');
select public.create_reservation(tests.resource_id('bike-1'), tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30'));
select tests.clear_authentication();
select tests.authenticate_as('tenant2@example.com');
select public.create_reservation(tests.resource_id('gym'), tests.local_ts(2, '10:00'), tests.local_ts(2, '11:00'), 3);
select tests.clear_authentication();

insert into public.reservations (resource_id, user_id, period, exclusive, status, checked_in_at)
values (tests.resource_id('bike-2'), tests.user_id('tenant2@example.com'),
        tstzrange(tests.local_ts(2, '12:00'), tests.local_ts(2, '12:30')), true, 'checked_in', now());
insert into public.maintenance_windows (resource_id, period, reason)
values (tests.resource_id('bike-1'), tstzrange(tests.local_ts(2, '15:00'), tests.local_ts(2, '16:00')), 'New belt');
insert into public.resource_cleaning_windows (resource_id, iso_weekday, starts_at, ends_at)
values (tests.resource_id('bike-1'),
        extract(isodow from (now() at time zone 'Europe/Budapest')::date + 2)::smallint, '12:00', '12:30');

create temporary table day2 as
  select tests.local_ts(2, '00:00') as f, tests.local_ts(3, '00:00') as t;
grant select on day2 to authenticated;

-- Tenant view (tenant2 looks at tenant1's private reservation) ---------------------------
select tests.authenticate_as('tenant2@example.com');
select results_eq(
  $$ select reservation_id, is_own, owner_apartment_code, owner_full_name, owner_phone, owner_email
       from public.get_occupancy((select f from day2), (select t from day2), tests.resource_id('bike-1'))
      where kind = 'reservation' $$,
  $$ values (null::uuid, false, 'A12', null::text, null::text, null::text) $$,
  '[FR-PROF-005] a private owner is shown to other tenants by apartment code only'
);
select results_eq(
  $$ select is_own, reservation_id is not null, owner_full_name, party_size
       from public.get_occupancy((select f from day2), (select t from day2), tests.resource_id('gym')) $$,
  $$ values (true, true, 'Tenant Two', 3) $$,
  '[FR-BOOK-001] own reservations carry their id and party size'
);
select is(
  (select checked_in from public.get_occupancy((select f from day2), (select t from day2), tests.resource_id('bike-2'))),
  true,
  '[FR-CHK-002] the check-in state is shown'
);
select results_eq(
  $$ select kind, reason from public.get_occupancy((select f from day2), (select t from day2), tests.resource_id('bike-1'))
      where kind = 'maintenance' $$,
  $$ values ('maintenance', 'New belt') $$,
  '[BR-009] maintenance windows are shown with their reason'
);
select results_eq(
  $$ select period from public.get_occupancy((select f from day2), (select t from day2), tests.resource_id('bike-1'))
      where kind = 'cleaning' $$,
  $$ select tstzrange(tests.local_ts(2, '12:00'), tests.local_ts(2, '12:30'), '[)') $$,
  '[BR-016] recurring cleaning windows are shown on their weekday in local time'
);
select is(
  (select count(distinct resource_id)::integer from public.get_occupancy((select f from day2), (select t from day2))
    where kind = 'reservation'),
  3,
  '[FR-BOOK-001] without a resource filter all resources are returned'
);
select tests.clear_authentication();

-- Public profile -----------------------------------------------------------------------
select tests.authenticate_as('tenant1@example.com');
select results_eq(
  $$ select owner_apartment_code, owner_full_name, owner_phone, owner_email, reservation_id
       from public.get_occupancy((select f from day2), (select t from day2), tests.resource_id('gym')) $$,
  $$ values ('B34', 'Tenant Two', '+36 1 222 2222', 'tenant2@example.com', null::uuid) $$,
  '[FR-PROF-005] a public owner is shown with apartment code, name, phone and e-mail'
);
select tests.clear_authentication();

select tests.authenticate_as('tenant2@example.com');
update public.profiles set profile_public = false where id = auth.uid();
select tests.clear_authentication();
select tests.authenticate_as('tenant1@example.com');
select results_eq(
  $$ select owner_apartment_code, owner_full_name, owner_phone, owner_email
       from public.get_occupancy((select f from day2), (select t from day2), tests.resource_id('gym')) $$,
  $$ values ('B34', null::text, null::text, null::text) $$,
  '[FR-PROF-005] switching to private hides name, phone and e-mail also for existing reservations'
);
select is(
  (select count(*)::integer from public.profiles where email = 'tenant2@example.com'),
  0,
  '[FR-PROF-005] other tenants'' profiles stay unreadable through the table'
);
select tests.clear_authentication();

-- Admin --------------------------------------------------------------------------------
select tests.authenticate_as('admin@example.com');
select results_eq(
  $$ select owner_apartment_code, owner_full_name, owner_phone, reservation_id is not null
       from public.get_occupancy((select f from day2), (select t from day2), tests.resource_id('bike-1'))
      where kind = 'reservation' $$,
  $$ values ('A12', 'Tenant One', '+36 1 111 1111', true) $$,
  '[FR-PROF-005] admins see all owner details and reservation ids'
);
select tests.clear_authentication();

-- Access ------------------------------------------------------------------------------
select tests.authenticate_as('outsider@example.com');
select throws_ok(
  $$ select * from public.get_occupancy(now(), now() + interval '1 day') $$,
  'SSB00', null, '[FR-AUTH-003] a non-whitelisted user cannot read availability'
);
select tests.clear_authentication();
select tests.authenticate_as('tenant1@example.com');
select throws_ok(
  $$ select * from public.get_occupancy(now(), now() + interval '40 days') $$,
  'SSB14', null, '[FR-BOOK-001] the requested range is limited to 32 days'
);
select tests.clear_authentication();
set local role anon;
select throws_ok(
  $$ select * from public.get_occupancy(now(), now() + interval '1 day') $$,
  '42501', null, '[NFR-SEC-002] anonymous visitors cannot read availability'
);
reset role;

select * from finish();
rollback;
