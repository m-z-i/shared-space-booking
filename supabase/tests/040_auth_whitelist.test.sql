-- Auth hook & whitelist lifecycle
-- Requirements: FR-AUTH-003, FR-WL-001, FR-WL-004, BR-012
begin;
select plan(7);

select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', tests.user_id('outsider@example.com'),
                       'claims', jsonb_build_object('email', 'outsider@example.com'))
  ) -> 'error' ->> 'http_code',
  '403',
  '[FR-AUTH-003] token hook rejects a non-whitelisted e-mail'
);

select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', tests.user_id('inactive@example.com'),
                       'claims', jsonb_build_object('email', 'inactive@example.com'))
  ) -> 'error' ->> 'http_code',
  '403',
  '[FR-AUTH-003] token hook rejects a deactivated e-mail'
);

select is(
  public.custom_access_token_hook(
    jsonb_build_object('user_id', tests.user_id('tenant1@example.com'),
                       'claims', jsonb_build_object('email', 'Tenant1@Example.com'))
  ) -> 'claims' ->> 'app_role',
  'tenant',
  '[FR-AUTH-003] token hook adds app_role (case-insensitive e-mail match)'
);

-- FR-WL-004 last admin
select throws_ok(
  $$ update public.allowed_emails set role = 'tenant' where email = 'admin@example.com' $$,
  'SSB30', null, '[FR-WL-004] the last admin cannot be demoted'
);

-- BR-012 whitelist removal cancels future reservations
insert into public.reservations (id, resource_id, user_id, period, exclusive)
values ('20000000-0000-4000-8000-000000000001', tests.resource_id('sauna'), tests.user_id('tenant2@example.com'),
        tstzrange(tests.local_ts(2, '18:00'), tests.local_ts(2, '19:30')), true);

select lives_ok(
  $$ update public.allowed_emails set active = false where email = 'tenant2@example.com' $$,
  '[FR-WL-001] admin can deactivate a tenant'
);

select is(
  (select status::text from public.reservations where id = '20000000-0000-4000-8000-000000000001'),
  'cancelled',
  '[BR-012] future reservations of a removed tenant are cancelled'
);

select is(
  (select count(*)::integer from public.audit_log
    where entity = 'allowed_emails' and entity_id = 'tenant2@example.com' and action = 'update'),
  1,
  '[FR-ADM-004] whitelist change is written to the audit log'
);

select * from finish();
rollback;
