-- Whitelist switch: open social sign-in while off, purge accounts without an active entry on switch-on
-- Requirements: FR-WL-007, FR-WL-008, FR-AUTH-003, BR-026, BR-018
begin;
select plan(26);

create function pg_temp.hook(p_email text, p_method text)
returns jsonb
language sql
as $$
  select public.custom_access_token_hook(
    jsonb_build_object('user_id', tests.user_id(p_email), 'authentication_method', p_method,
                       'claims', jsonb_build_object('email', p_email))
  );
$$;

update public.settings set max_future_bookings = 10, max_per_resource_per_day = 2 where id;
update auth.users set email_confirmed_at = now() where email in ('outsider@example.com', 'inactive@example.com');

-- Whitelist on (default)
select is((select whitelist_enabled from public.settings where id), true,
  '[FR-WL-007] the whitelist is on by default');
select is(pg_temp.hook('outsider@example.com', 'oauth') -> 'error' ->> 'http_code', '403',
  '[FR-AUTH-003] while on, an account without an entry gets no token');

select tests.authenticate_as('outsider@example.com');
select is(public.is_allowed(), false, '[FR-AUTH-003] while on, an account without an entry has no data access');
select is((select count(*)::int from public.get_my_account()), 0,
  '[FR-AUTH-003] while on, an account without an entry has no account row');
select throws_ok($$ select * from public.whitelist_purge_preview() $$, 'SSB00', null,
  '[FR-WL-007] a non-admin cannot see the purge preview');
select tests.clear_authentication();

-- Whitelist off
update public.settings set whitelist_enabled = false where id;

select is(pg_temp.hook('outsider@example.com', 'oauth') -> 'claims' ->> 'app_role', 'tenant',
  '[BR-026] while off, a social-login account without an entry gets a tenant token');
select is(pg_temp.hook('outsider@example.com', 'token_refresh') -> 'claims' ->> 'app_role', 'tenant',
  '[BR-026] while off, its token can be refreshed');
select is(pg_temp.hook('inactive@example.com', 'oauth') -> 'error' ->> 'http_code', '403',
  '[BR-026] while off, a deactivated entry is still rejected');
update public.settings set email_password_enabled = true where id;
select is(pg_temp.hook('outsider@example.com', 'password') -> 'error' ->> 'http_code', '403',
  '[BR-026] while off, e-mail + password without an entry is still rejected');
select is(pg_temp.hook('tenant1@example.com', 'password') -> 'claims' ->> 'app_role', 'tenant',
  '[FR-AUTH-007] while off, e-mail + password still works for a whitelisted e-mail');
select is(pg_temp.hook('admin@example.com', 'oauth') -> 'claims' ->> 'app_role', 'admin',
  '[FR-AUTH-003] while off, admins keep their role');

-- Make the outsider old enough for the nightly cleanup: it must not delete them while off.
update auth.users set created_at = now() - interval '3 days' where email = 'outsider@example.com';
select is(public.cleanup_orphan_users(), 0, '[BR-026] while off, the nightly cleanup deletes nobody');

select tests.authenticate_as('outsider@example.com');
select is(public.is_allowed(), true, '[BR-026] while off, an account without an entry has data access');
select results_eq(
  $$ select apartment_code, role::text from public.get_my_account() $$,
  $$ values (null::text, 'tenant'::text) $$,
  '[BR-026] its account has no apartment code and the tenant role');
select lives_ok(
  $$ select public.create_reservation(tests.resource_id('bike-1'),
       tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30')) $$,
  '[FR-WL-007] while off, an account without an entry can book');
select tests.clear_authentication();

select tests.authenticate_as('inactive@example.com');
select is(public.is_allowed(), false, '[BR-026] while off, a deactivated entry still has no data access');
select tests.clear_authentication();

-- Preview and purge on switch-on
select tests.authenticate_as('admin@example.com');
select results_eq(
  $$ select accounts, reservations from public.whitelist_purge_preview() $$,
  $$ values (2, 1) $$,
  '[FR-WL-007] the preview counts accounts without an active entry and their open reservations');

-- tenant1 waits for the outsider's bike slot.
select tests.clear_authentication();
insert into public.reservations (id, resource_id, user_id, period, exclusive, status)
values ('40000000-0000-4000-8000-000000000001', tests.resource_id('bike-1'), tests.user_id('outsider@example.com'),
        tstzrange(now() - interval '2 days', now() - interval '2 days' + interval '30 minutes'), true, 'completed');
insert into public.waitlist_entries (resource_id, user_id, period, exclusive, party_size)
values (tests.resource_id('bike-1'), tests.user_id('tenant1@example.com'),
        tstzrange(tests.local_ts(2, '10:00'), tests.local_ts(2, '10:30')), true, 1);

select tests.authenticate_as('admin@example.com');
select lives_ok($$ update public.settings set whitelist_enabled = true where id $$,
  '[FR-WL-007] an admin can switch the whitelist on');
select tests.clear_authentication();

select is((select count(*)::int from auth.users where email in ('outsider@example.com', 'inactive@example.com')), 0,
  '[BR-026] accounts without an active entry are deleted, deactivated ones included');
select is((select count(*)::int from public.profiles where email = 'outsider@example.com'), 0,
  '[BR-026] their profiles are deleted');
select is((select count(*)::int from auth.users where email in ('admin@example.com', 'tenant1@example.com', 'tenant2@example.com')), 3,
  '[BR-026] whitelisted accounts are kept');
select is(
  (select count(*)::int from public.reservations
    where cancel_reason = 'whitelist_enabled' and status = 'cancelled' and user_id is null),
  1, '[BR-026] the open reservation is cancelled and no longer points to the deleted user');
select is(
  (select user_id from public.reservations where id = '40000000-0000-4000-8000-000000000001'),
  null, '[BR-026] past reservations are kept anonymised');
select is(
  (select status::text from public.waitlist_entries where user_id = tests.user_id('tenant1@example.com')),
  'offered', '[BR-018] the freed time is offered to the next person waiting');
select is(
  (select count(*)::int from public.audit_log
    where action = 'account_deleted' and actor_id = tests.user_id('admin@example.com')),
  2, '[FR-ADM-004] each deleted account is written to the audit log');

-- Switching on again deletes nothing more; switching off deletes nothing.
update public.settings set whitelist_enabled = false where id;
update public.settings set whitelist_enabled = true where id;
select is((select count(*)::int from auth.users), 3, '[FR-WL-007] switching off and on again keeps whitelisted accounts');

select * from finish();
rollback;
