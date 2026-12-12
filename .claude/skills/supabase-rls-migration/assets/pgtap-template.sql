-- pgTAP: <area>
-- Requirements: FR-XXX-NNN
begin;
select plan(3);

-- Arrange: seed users exist via seed.sql (tenant1@example.com, admin@example.com, outsider@example.com)

-- [FR-XXX-NNN] tenant can do the allowed thing
select tests.authenticate_as('tenant1@example.com');
select lives_ok(
  $$ select public.create_example_item('hello') $$,
  '[FR-XXX-NNN] tenant can create an item'
);

-- [FR-XXX-NNN] tenant cannot write directly to the table
select throws_ok(
  $$ insert into public.example_items (owner_id, title) values (auth.uid(), 'x') $$,
  '42501',
  null,
  '[NFR-SEC-003] direct insert is denied'
);

-- [FR-AUTH-003] non-whitelisted user is rejected
select tests.authenticate_as('outsider@example.com');
select throws_ok(
  $$ select public.create_example_item('nope') $$,
  'SSB00',
  null,
  '[FR-AUTH-003] non-whitelisted user cannot create'
);

select tests.clear_authentication();
select * from finish();
rollback;
