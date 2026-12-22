-- Admin: deactivate or transfer residents, bulk cancel, opening hours, resource order
-- Requirements: FR-WL-001, FR-WL-006, FR-RES-001, FR-RES-002, FR-RES-003, FR-RES-004, BR-012
begin;
select plan(25);

select tests.create_tenant('adm9@example.com', 'admin');
select tests.create_tenant(u || '@example.com') from unnest(array['gone9', 'move9', 'heir9', 'off9', 'own9']) as u;
-- Signed in never: on the list, but no profile yet.
insert into public.allowed_emails (email, apartment_code) values ('new9@example.com', 'C15');
update public.allowed_emails set active = false where email = 'off9@example.com';

insert into public.reservations (id, resource_id, user_id, period, exclusive, status)
values
  -- gone9: running + future + past
  ('90000000-0000-4000-8000-000000000001', tests.resource_id('bike-1'), tests.user_id('gone9@example.com'),
   tstzrange(now() - interval '10 minutes', now() + interval '20 minutes'), true, 'checked_in'),
  ('90000000-0000-4000-8000-000000000002', tests.resource_id('bike-2'), tests.user_id('gone9@example.com'),
   tstzrange(now() + interval '1 day', now() + interval '1 day 1 hour'), true, 'booked'),
  ('90000000-0000-4000-8000-000000000003', tests.resource_id('bike-2'), tests.user_id('gone9@example.com'),
   tstzrange(now() - interval '2 days', now() - interval '2 days' + interval '30 minutes'), true, 'completed'),
  -- move9: running + future, to be transferred
  ('90000000-0000-4000-8000-000000000004', tests.resource_id('treadmill-1'), tests.user_id('move9@example.com'),
   tstzrange(now() - interval '10 minutes', now() + interval '20 minutes'), true, 'checked_in'),
  ('90000000-0000-4000-8000-000000000005', tests.resource_id('treadmill-2'), tests.user_id('move9@example.com'),
   tstzrange(now() + interval '1 day', now() + interval '1 day 1 hour'), true, 'booked'),
  -- own9: two future ones and one past, for the bulk cancel
  ('90000000-0000-4000-8000-000000000006', tests.resource_id('elliptical-1'), tests.user_id('own9@example.com'),
   tstzrange(now() + interval '2 days', now() + interval '2 days 1 hour'), true, 'booked'),
  ('90000000-0000-4000-8000-000000000007', tests.resource_id('elliptical-1'), tests.user_id('own9@example.com'),
   tstzrange(now() + interval '3 days', now() + interval '3 days 1 hour'), true, 'booked'),
  ('90000000-0000-4000-8000-000000000008', tests.resource_id('elliptical-1'), tests.user_id('own9@example.com'),
   tstzrange(now() - interval '3 days', now() - interval '3 days' + interval '1 hour'), true, 'completed');

-- ---------------------------------------------------------------------------
-- Tenants cannot use the admin functions
-- ---------------------------------------------------------------------------
select tests.authenticate_as('own9@example.com');
select throws_ok($$ select public.deactivate_resident('gone9@example.com') $$, 'SSB00', null,
  '[FR-WL-001] a tenant cannot deactivate a resident');
select throws_ok(
  $$ select public.admin_cancel_reservations(array['90000000-0000-4000-8000-000000000002'::uuid]) $$,
  'SSB00', null, '[FR-RES-004] a tenant cannot cancel other people''s reservations in bulk');
select throws_ok(
  format($$ select public.set_opening_hours(%L, '[]') $$, tests.resource_id('bbq')),
  'SSB00', null, '[FR-RES-003] a tenant cannot change opening hours');
select throws_ok(
  format($$ select public.reorder_resources(array[%L::uuid]) $$, tests.resource_id('bbq')),
  'SSB00', null, '[FR-RES-001] a tenant cannot reorder resources');
select tests.clear_authentication();

-- ---------------------------------------------------------------------------
-- Deactivate without transfer: running and future reservations are cancelled
-- ---------------------------------------------------------------------------
select tests.authenticate_as('adm9@example.com');
select throws_ok($$ select public.deactivate_resident('nobody9@example.com') $$, 'SSB32', null,
  '[FR-WL-001] an unknown or inactive e-mail is reported');
select is(public.deactivate_resident(' Gone9@Example.com '), 0,
  '[BR-012] deactivating without a transfer moves nothing');
select tests.clear_authentication();

select is((select active from public.allowed_emails where email = 'gone9@example.com'), false,
  '[FR-WL-001] the entry is inactive');
select is((select status::text from public.reservations where id = '90000000-0000-4000-8000-000000000001'),
  'cancelled', '[BR-012] a running reservation is cancelled');
select is((select status::text from public.reservations where id = '90000000-0000-4000-8000-000000000002'),
  'cancelled', '[BR-012] a future reservation is cancelled');
select is((select status::text from public.reservations where id = '90000000-0000-4000-8000-000000000003'),
  'completed', '[BR-012] past reservations stay as they were');

-- ---------------------------------------------------------------------------
-- Transfer                                                     FR-WL-006, OQ-018
-- ---------------------------------------------------------------------------
select tests.authenticate_as('adm9@example.com');
select throws_ok(
  format($$ select public.deactivate_resident('move9@example.com', %L) $$, tests.user_id('move9@example.com')),
  'SSB31', null, '[FR-WL-006] the new owner must be someone else');
select throws_ok(
  format($$ select public.deactivate_resident('move9@example.com', %L) $$, tests.user_id('off9@example.com')),
  'SSB31', null, '[FR-WL-006] the new owner must be active');
select throws_ok(
  $$ select public.deactivate_resident('move9@example.com', gen_random_uuid()) $$,
  'SSB31', null, '[FR-WL-006] the new owner must have signed in');
select is((select active from public.allowed_emails where email = 'move9@example.com'), true,
  '[FR-WL-006] a rejected transfer changes nothing');
select is(
  public.deactivate_resident('move9@example.com', tests.user_id('heir9@example.com')), 2,
  '[FR-WL-006] both running and future reservations are transferred');
select tests.clear_authentication();

select is(
  (select count(*)::int from public.reservations
    where id in ('90000000-0000-4000-8000-000000000004', '90000000-0000-4000-8000-000000000005')
      and user_id = tests.user_id('heir9@example.com') and status in ('booked', 'checked_in')),
  2, '[BR-012] transferred reservations keep resource, time and status with the new owner');
select is((select active from public.allowed_emails where email = 'move9@example.com'), false,
  '[FR-WL-006] the old owner is deactivated in the same step');
select is(
  (select count(*)::int from public.notification_outbox
    where user_id = tests.user_id('heir9@example.com') and template = 'reservations_transferred'),
  2, '[FR-NOTIF-004] the new owner is notified by e-mail and push');
select is(
  (select count(*)::int from public.audit_log
    where action = 'transfer_reservations' and entity_id = 'move9@example.com'),
  1, '[FR-ADM-004] the transfer is logged');

-- ---------------------------------------------------------------------------
-- Bulk cancel                                       FR-RES-002, FR-RES-004, FR-RES-006
-- ---------------------------------------------------------------------------
select tests.authenticate_as('adm9@example.com');
select is(
  public.admin_cancel_reservations(array[
    '90000000-0000-4000-8000-000000000006', '90000000-0000-4000-8000-000000000007',
    '90000000-0000-4000-8000-000000000008']::uuid[], 'maintenance'),
  2, '[FR-RES-004] future reservations are cancelled, past ones skipped');
select tests.clear_authentication();

select is(
  (select count(*)::int from public.notification_outbox
    where user_id = tests.user_id('own9@example.com') and template = 'cancelled_by_admin'),
  4, '[FR-NOTIF-004] each owner is told by e-mail and push');

-- ---------------------------------------------------------------------------
-- Opening hours and order                                         FR-RES-003, FR-RES-001
-- ---------------------------------------------------------------------------
select tests.authenticate_as('adm9@example.com');
select lives_ok(
  format($$ select public.set_opening_hours(%L,
    '[{"iso_weekday": 6, "opens_at": "10:00", "closes_at": "20:00"},
      {"iso_weekday": 7, "opens_at": "10:00", "closes_at": "18:00"}]') $$, tests.resource_id('bbq')),
  '[FR-RES-003] an admin replaces the opening hours');
select is(
  (select array_agg(iso_weekday order by iso_weekday)::int[] from public.resource_opening_hours
    where resource_id = tests.resource_id('bbq')),
  array[6, 7], '[BR-004] days left out are closed');
select is(
  (select count(*)::int from public.audit_log
    where action = 'set_opening_hours' and entity_id = tests.resource_id('bbq')::text),
  1, '[FR-ADM-004] the change of opening hours is logged');
select lives_ok(
  format($$ select public.reorder_resources(array[%L, %L]::uuid[]) $$,
    tests.resource_id('pool'), tests.resource_id('bbq')),
  '[FR-RES-001] an admin reorders resources');
select tests.clear_authentication();

select ok(
  (select sort_order from public.resources where key = 'pool') < (select sort_order from public.resources where key = 'bbq'),
  '[FR-RES-001] the new order is stored');

select * from finish();
rollback;
