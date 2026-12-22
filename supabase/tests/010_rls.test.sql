-- RLS & access control
-- Requirements: NFR-SEC-002, NFR-SEC-003, FR-AUTH-003, FR-WL-001
begin;
select plan(14);

-- [NFR-SEC-002] every table in public has RLS enabled
select is(
  (select count(*)::integer from pg_tables where schemaname = 'public' and not rowsecurity),
  0,
  '[NFR-SEC-002] all public tables have row level security enabled'
);

-- [NFR-SEC-002] anon has no table privileges in public
select is_empty(
  $$ select c.relname
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'v', 'm')
        and has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') $$,
  '[NFR-SEC-002] anon role has no table privileges'
);

-- Tenant ---------------------------------------------------------------------
select tests.authenticate_as('tenant1@example.com');

select ok(public.is_allowed(), '[FR-AUTH-003] whitelisted tenant is allowed');
select ok(not public.is_admin(), '[FR-AUTH-003] tenant is not admin');

select is(
  (select count(*)::integer from public.resources),
  10,
  '[FR-BOOK-001] tenant sees the 10 active resources'
);

select is_empty(
  'select * from public.allowed_emails',
  '[FR-WL-001] tenant cannot read the whitelist'
);

select throws_ok(
  $$ insert into public.reservations (resource_id, user_id, period, exclusive)
     values (tests.resource_id('bike-1'), auth.uid(), tstzrange(now() + interval '1 day', now() + interval '1 day 1 hour'), true) $$,
  '42501',
  null,
  '[NFR-SEC-003] tenant cannot insert reservations directly'
);

select throws_ok(
  $$ update public.profiles set email = 'x@example.com' where id = auth.uid() $$,
  '42501',
  null,
  '[NFR-SEC-003] tenant cannot change own e-mail'
);

select lives_ok(
  $$ update public.profiles set locale = 'de' where id = auth.uid() $$,
  '[FR-PROF-002] tenant can change own language'
);

select is_empty(
  $$ select * from public.profiles where email = 'tenant2@example.com' $$,
  '[OQ-005] tenant cannot read other profiles'
);

-- Inactive & outsider --------------------------------------------------------
select tests.clear_authentication();
select tests.authenticate_as('inactive@example.com');
select is_empty('select * from public.resources', '[FR-AUTH-003] deactivated user sees no data');

select tests.clear_authentication();
select tests.authenticate_as('outsider@example.com');
select is_empty('select * from public.resources', '[FR-AUTH-003] non-whitelisted user sees no data');

-- Admin ----------------------------------------------------------------------
select tests.clear_authentication();
select tests.authenticate_as('admin@example.com');
select is(
  (select count(*)::integer from public.allowed_emails),
  4,
  '[FR-WL-001] admin can read the whitelist'
);
select lives_ok(
  $$ insert into public.allowed_emails (email, apartment_code, label) values ('new@example.com', 'D11', 'New tenant') $$,
  '[FR-WL-001] admin can add a whitelist entry'
);

select tests.clear_authentication();
select * from finish();
rollback;
