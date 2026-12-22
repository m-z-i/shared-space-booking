-- Cleaning windows: RLS and integrity
-- Requirements: FR-RES-006, BR-016, NFR-SEC-002, FR-ADM-004
begin;
select plan(7);

select tests.authenticate_as('tenant1@example.com');
select is(
  (select count(*)::integer from public.resource_cleaning_windows),
  2,
  '[FR-RES-006] residents can read cleaning windows (shown in the booking view)'
);
select throws_ok(
  $$ insert into public.resource_cleaning_windows (resource_id, iso_weekday, starts_at, ends_at)
     values (tests.resource_id('gym'), 2, '09:00', '09:30') $$,
  '42501', null, '[FR-RES-006] residents cannot add cleaning windows'
);
select is_empty(
  $$ delete from public.resource_cleaning_windows returning id $$,
  '[FR-RES-006] residents cannot delete cleaning windows'
);

select tests.clear_authentication();
select tests.authenticate_as('outsider@example.com');
select is_empty(
  'select * from public.resource_cleaning_windows',
  '[NFR-SEC-002] non-whitelisted users cannot read cleaning windows'
);

select tests.clear_authentication();
select tests.authenticate_as('admin@example.com');
select lives_ok(
  $$ insert into public.resource_cleaning_windows (resource_id, iso_weekday, starts_at, ends_at)
     values (tests.resource_id('gym'), 2, '09:00', '09:30') $$,
  '[FR-RES-006] admins can add cleaning windows'
);
select throws_ok(
  $$ insert into public.resource_cleaning_windows (resource_id, iso_weekday, starts_at, ends_at)
     values (tests.resource_id('gym'), 3, '10:00', '09:30') $$,
  '23514', null, '[FR-RES-006] a cleaning window ends after it starts'
);

select tests.clear_authentication();
select is(
  (select count(*)::integer from public.audit_log where entity = 'resource_cleaning_windows' and action = 'insert'),
  3,
  '[FR-ADM-004] cleaning window changes are audited'
);

select * from finish();
rollback;
