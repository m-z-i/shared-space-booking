-- Whitelist apartment codes and profile fields
-- Requirements: FR-WL-001, FR-PROF-001, FR-PROF-005, FR-NOTIF-006, OQ-015
begin;
select plan(11);

-- FR-WL-001 apartment code ------------------------------------------------------
select throws_ok(
  $$ insert into public.allowed_emails (email, apartment_code) values ('bad-code@example.com', 'e23') $$,
  '23514', null, '[FR-WL-001] apartment code must match ^[A-Z][0-9]{2,4}$'
);
select throws_ok(
  $$ insert into public.allowed_emails (email, role) values ('no-code@example.com', 'tenant') $$,
  '23514', null, '[FR-WL-001] a tenant entry needs an apartment code'
);
select lives_ok(
  $$ insert into public.allowed_emails (email, role) values ('manager@example.com', 'admin') $$,
  '[FR-WL-001] an admin entry may omit the apartment code'
);
select lives_ok(
  $$ insert into public.allowed_emails (email, role, apartment_code) values ('e23@example.com', 'tenant', 'E23') $$,
  '[FR-WL-001] a valid apartment code is accepted'
);

-- FR-PROF-001 / 005 profile defaults and edits ----------------------------------
select results_eq(
  $$ select full_name, profile_public from public.profiles where email = 'tenant1@example.com' $$,
  $$ values ('Anna'::text, false) $$,
  '[FR-PROF-005] full name comes from sign-in metadata, profiles are private by default'
);

select tests.authenticate_as('tenant1@example.com');
select lives_ok(
  $$ update public.profiles set full_name = 'Anna K.', phone = '+36 30 123 4567', profile_public = true
      where id = auth.uid() $$,
  '[FR-PROF-001] tenant can edit name, phone and visibility'
);
select throws_ok(
  $$ update public.profiles set phone = 'call me' where id = auth.uid() $$,
  '23514', null, '[FR-PROF-001] phone numbers are validated'
);
select throws_ok(
  $$ update public.profiles set full_name = '   ' where id = auth.uid() $$,
  '23514', null, '[FR-PROF-001] full name cannot be blank'
);
select is_empty(
  $$ select apartment_code from public.allowed_emails $$,
  '[FR-PROF-001] the apartment code is not editable or readable through the whitelist by tenants'
);
select tests.clear_authentication();

select hasnt_column('public', 'profiles', 'notify_email_reminder',
  '[FR-NOTIF-006] e-mail reminders are not offered (ADR-0013)');
select hasnt_column('public', 'profiles', 'display_name', '[FR-PROF-001] the profile stores full_name');

select * from finish();
rollback;
