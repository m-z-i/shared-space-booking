-- Settings singleton: defaults and admin-only changes
-- Requirements: FR-ADM-003, FR-AUTH-007, BR-006, BR-007, BR-015, BR-018, ADR-0014
begin;
select plan(7);

select results_eq(
  $$ select time_step_minutes, max_future_bookings, max_per_resource_per_day, waitlist_offer_minutes,
            email_password_enabled
       from public.settings $$,
  $$ values (5, 3, 1, 30, false) $$,
  '[FR-ADM-003] defaults: 5 min steps, 3 future, 1 per day, 30 min offers, password sign-in off'
);

select hasnt_column('public', 'settings', 'geofence_lat', '[ADR-0011] no geofence settings');

select tests.authenticate_as('tenant1@example.com');
select is_empty(
  $$ update public.settings set email_password_enabled = true where id returning id $$,
  '[FR-ADM-003] tenants cannot change settings'
);
select tests.clear_authentication();

select tests.authenticate_as('admin@example.com');
select lives_ok(
  $$ update public.settings set email_password_enabled = true, waitlist_offer_minutes = 15 where id $$,
  '[FR-AUTH-007] admins can switch e-mail + password sign-in on'
);
select throws_ok(
  $$ update public.settings set waitlist_offer_minutes = 1 where id $$,
  '23514', null, '[BR-018] waitlist offer validity has a sensible minimum'
);
select throws_ok(
  $$ update public.settings set time_step_minutes = 7 where id $$,
  '23514', null, '[BR-015] only supported time steps are accepted'
);
select tests.clear_authentication();

select is(
  (select count(*)::integer from public.audit_log where entity = 'settings' and action = 'update'),
  1,
  '[FR-ADM-004] settings changes are audited'
);

select * from finish();
rollback;
