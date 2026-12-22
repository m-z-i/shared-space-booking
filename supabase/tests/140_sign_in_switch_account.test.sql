-- E-mail + password switch in the token hook, sign-in page RPC and own account
-- Requirements: FR-AUTH-003, FR-AUTH-004, FR-AUTH-007, FR-PROF-001, ADR-0014
begin;
select plan(16);

create function pg_temp.hook(p_email text, p_method text)
returns jsonb
language sql
as $$
  select public.custom_access_token_hook(
    jsonb_build_object('user_id', tests.user_id(p_email), 'authentication_method', p_method,
                       'claims', jsonb_build_object('email', p_email))
  );
$$;

-- Switch off (default)
select is(pg_temp.hook('tenant1@example.com', 'oauth') -> 'claims' ->> 'app_role', 'tenant',
  '[FR-AUTH-001] provider sign-in works while e-mail + password is off');
select is(pg_temp.hook('tenant1@example.com', 'token_refresh') -> 'claims' ->> 'app_role', 'tenant',
  '[FR-AUTH-004] token refresh works while e-mail + password is off');
select is(pg_temp.hook('tenant1@example.com', 'password') -> 'error' ->> 'http_code', '403',
  '[FR-AUTH-007] password sign-in yields no token while the switch is off');
select is(pg_temp.hook('tenant1@example.com', 'otp') -> 'error' ->> 'http_code', '403',
  '[FR-AUTH-007] code sign-in yields no token while the switch is off');
select is(pg_temp.hook('tenant1@example.com', 'recovery') -> 'error' ->> 'http_code', '403',
  '[FR-AUTH-007] recovery yields no token while the switch is off');
select is(public.email_password_enabled(), false,
  '[FR-AUTH-007] the sign-in page sees the switch off');

-- Switch on
update public.settings set email_password_enabled = true where id;
select is(pg_temp.hook('tenant1@example.com', 'password') -> 'claims' ->> 'app_role', 'tenant',
  '[FR-AUTH-007] password sign-in works once the switch is on');
select is(pg_temp.hook('tenant1@example.com', 'otp') -> 'claims' ->> 'app_role', 'tenant',
  '[FR-AUTH-007] the confirmation code gives a session once the switch is on');
select is(pg_temp.hook('outsider@example.com', 'password') -> 'error' ->> 'http_code', '403',
  '[FR-AUTH-003] a non-whitelisted e-mail gets no token with the switch on');

-- Unconfirmed e-mail
update auth.users set email_confirmed_at = null where email = 'tenant2@example.com';
select is(pg_temp.hook('tenant2@example.com', 'oauth') -> 'error' ->> 'http_code', '403',
  '[FR-AUTH-003] an unconfirmed e-mail gets no token');

-- Anonymous visitors may read the switch, nothing else
set local role anon;
select is(public.email_password_enabled(), true, '[FR-AUTH-007] anon can read the switch');
select throws_ok($$ select * from public.get_my_account() $$, '42501', null,
  '[FR-PROF-001] anon cannot read an account');
reset role;

-- Own account
select tests.authenticate_as('tenant1@example.com');
select results_eq(
  $$ select email, full_name, apartment_code, role::text from public.get_my_account() $$,
  $$ values ('tenant1@example.com'::text, 'Anna'::text, 'A12'::text, 'tenant'::text) $$,
  '[FR-PROF-001] own account includes apartment code and role'
);
select tests.clear_authentication();

select tests.authenticate_as('admin@example.com');
select is((select role::text from public.get_my_account()), 'admin',
  '[FR-PROF-001] admins see the admin role');
select tests.clear_authentication();

select tests.authenticate_as('inactive@example.com');
select is_empty($$ select * from public.get_my_account() $$,
  '[FR-AUTH-003] a deactivated resident gets no account (the app signs out)');
select tests.clear_authentication();

select tests.authenticate_as('outsider@example.com');
select is_empty($$ select * from public.get_my_account() $$,
  '[FR-AUTH-003] a non-whitelisted user gets no account');
select tests.clear_authentication();

select * from finish();
rollback;
