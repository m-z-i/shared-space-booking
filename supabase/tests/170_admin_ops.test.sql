-- Admin overview figures, backup results and their retention
-- Requirements: FR-ADM-001, FR-ADM-004, NFR-BAK-001, NFR-RET-001
begin;
select plan(12);

select has_table('public', 'backup_runs', '[NFR-BAK-001] backup results are recorded');

insert into public.backup_runs (finished_at, success)
values (now() - interval '100 days', true), (now() - interval '1 day', false), (now() - interval '2 hours', true);

-- Tenants see neither the backup results nor the overview
select tests.authenticate_as('tenant1@example.com');
select is_empty($$ select id from public.backup_runs $$, '[FR-ADM-001] tenants cannot read backup results');
select throws_ok($$ select public.admin_overview() $$, 'SSB00', null, '[FR-ADM-001] tenants get no admin overview');
select is_empty($$ select id from public.audit_log $$, '[FR-ADM-004] tenants cannot read the audit log');
select tests.clear_authentication();

select tests.authenticate_as('admin@example.com');
select is((select count(*)::int from public.backup_runs), 3, '[FR-ADM-001] admins read backup results');
select is(public.admin_overview() -> 'lastBackup' ->> 'success', 'true',
  '[FR-ADM-001] the overview shows the latest backup');
select is((public.admin_overview() ->> 'emailDailyBudget')::int,
  (select email_daily_budget from public.settings),
  '[FR-NOTIF-007] the overview shows the daily e-mail budget');
select is((public.admin_overview() ->> 'emailsSentToday')::int, 0, '[FR-NOTIF-007] and the e-mails sent today');
select throws_ok($$ update public.settings set timezone = 'Mars/Olympus' where id $$, 'SSB33', null,
  '[FR-ADM-003] an unknown timezone is rejected');
select lives_ok($$ update public.settings set timezone = 'Europe/Vienna' where id $$,
  '[FR-ADM-003] admins can change the timezone');
select is((select timezone from public.settings), 'Europe/Vienna', '[FR-ADM-003] the new timezone is stored');
select tests.clear_authentication();

select public.apply_retention();
select is((select count(*)::int from public.backup_runs), 2, '[NFR-RET-001] backup results are kept 90 days');

select * from finish();
rollback;
