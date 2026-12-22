-- Own account deletion: future time freed, past reservations anonymised, personal rows gone
-- Requirements: FR-PROF-004, BR-008, BR-018
begin;
select plan(11);

update public.settings set max_future_bookings = 10, max_per_resource_per_day = 2 where id;
select tests.create_tenant(u || '@example.com') from unnest(array['del1', 'del2', 'delw']) as u;

insert into public.reservations (id, resource_id, user_id, period, exclusive, status)
values
  ('30000000-0000-4000-8000-000000000001', tests.resource_id('bike-1'), tests.user_id('del1@example.com'),
   tstzrange(now() - interval '2 days', now() - interval '2 days' + interval '30 minutes'), true, 'completed'),
  ('30000000-0000-4000-8000-000000000002', tests.resource_id('bike-1'), tests.user_id('del1@example.com'),
   tstzrange(now() + interval '2 hours', now() + interval '3 hours'), true, 'booked'),
  ('30000000-0000-4000-8000-000000000003', tests.resource_id('bike-2'), tests.user_id('del1@example.com'),
   tstzrange(now() - interval '10 minutes', now() + interval '20 minutes'), true, 'checked_in'),
  ('30000000-0000-4000-8000-000000000004', tests.resource_id('treadmill-1'), tests.user_id('del2@example.com'),
   tstzrange(now() + interval '2 hours', now() + interval '3 hours'), true, 'booked');

-- delw waits for del1's future bike slot; del1 waits for something too.
insert into public.waitlist_entries (resource_id, user_id, period, exclusive, party_size)
values
  (tests.resource_id('bike-1'), tests.user_id('delw@example.com'),
   tstzrange(now() + interval '2 hours', now() + interval '3 hours'), true, 1),
  (tests.resource_id('treadmill-1'), tests.user_id('del1@example.com'),
   tstzrange(now() + interval '2 hours', now() + interval '3 hours'), true, 1);

-- Anonymous visitors cannot call it
set local role anon;
select throws_ok($$ select public.delete_my_account() $$, '42501', null,
  '[FR-PROF-004] anon cannot delete an account');
reset role;

select tests.authenticate_as('del1@example.com');
select lives_ok($$ select public.delete_my_account() $$, '[FR-PROF-004] a user can delete their own account');
select tests.clear_authentication();

select is((select count(*)::int from auth.users where email = 'del1@example.com'), 0,
  '[FR-PROF-004] the auth user is deleted');
select is((select count(*)::int from public.profiles where email = 'del1@example.com'), 0,
  '[FR-PROF-004] the profile is deleted');
select is(
  (select status::text from public.reservations where id = '30000000-0000-4000-8000-000000000002'),
  'cancelled', '[BR-008] a future reservation is cancelled, so its time is free');
select is(
  (select status::text from public.reservations where id = '30000000-0000-4000-8000-000000000003'),
  'cancelled', '[BR-008] a running reservation is cancelled too');
select is(
  (select user_id from public.reservations where id = '30000000-0000-4000-8000-000000000001'),
  null, '[FR-PROF-004] past reservations are kept anonymised');
select is(
  (select count(*)::int from public.reservations
    where id in ('30000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003')
      and user_id is not null),
  0, '[FR-PROF-004] no reservation points to the deleted user');
select is(
  (select count(*)::int from public.waitlist_entries w
    where w.resource_id = tests.resource_id('treadmill-1') and w.user_id is null),
  0, '[FR-PROF-004] the user''s waitlist entries are deleted');
select is(
  (select status::text from public.waitlist_entries where user_id = tests.user_id('delw@example.com')),
  'offered', '[BR-018] the freed time is offered to the next person waiting');
select is(
  (select status::text from public.reservations where id = '30000000-0000-4000-8000-000000000004'),
  'booked', '[FR-PROF-004] other users'' reservations are untouched');

select * from finish();
rollback;
