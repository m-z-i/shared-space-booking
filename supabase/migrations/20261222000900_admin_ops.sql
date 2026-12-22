-- Admin overview: backup results and today's e-mail usage.
-- Requirements: FR-ADM-001, FR-NOTIF-007, NFR-BAK-001, NFR-RET-001
-- ADRs: ADR-0008
--
-- The nightly backup runs in GitHub Actions (backup.yml) and records each result here with the
-- database owner role, so the admin overview can show the last backup. No personal data.

create table public.backup_runs (
  id          bigint generated always as identity primary key,
  finished_at timestamptz not null default now(),
  success     boolean not null
);

create index backup_runs_finished_idx on public.backup_runs (finished_at desc);

alter table public.backup_runs enable row level security;
revoke all on public.backup_runs from anon, authenticated;
grant select on public.backup_runs to authenticated;
create policy backup_runs_admin_select on public.backup_runs for select to authenticated
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Overview figures that need more than a table read                FR-ADM-001
-- { "emailsSentToday": 34, "emailDailyBudget": 280,
--   "lastBackup": { "finishedAt": "…", "success": true } | null }
-- ---------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_backup public.backup_runs;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  select * into v_backup from public.backup_runs b order by b.finished_at desc limit 1;

  return jsonb_build_object(
    'emailsSentToday', public.emails_sent_today(),
    'emailDailyBudget', (select s.email_daily_budget from public.settings s where s.id),
    'lastBackup', case when v_backup.id is null then null
                       else jsonb_build_object('finishedAt', v_backup.finished_at, 'success', v_backup.success) end
  );
end;
$$;

revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- ---------------------------------------------------------------------------
-- The timezone is admin-editable (FR-ADM-003, OQ-023): only names Postgres knows are accepted.
-- Opening hours, cleaning windows and seasons stay local wall-clock times in the new zone.
-- ---------------------------------------------------------------------------
create or replace function public.settings_check_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = new.timezone) then
    raise exception using errcode = 'SSB33', message = 'invalid_timezone';
  end if;
  return new;
end;
$$;

create trigger settings_check_timezone
  before insert or update of timezone on public.settings
  for each row execute function public.settings_check_timezone();

-- ---------------------------------------------------------------------------
-- Retention: backup results are kept 90 days     NFR-RET-001 (replaces the initial version)
-- ---------------------------------------------------------------------------
create or replace function public.apply_retention()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.reservations r where upper(r.period) < pg_catalog.now() - interval '12 months';
  delete from public.audit_log l where l.created_at < pg_catalog.now() - interval '12 months';
  delete from public.notification_outbox o
   where o.status in ('sent', 'cancelled', 'failed') and o.created_at < pg_catalog.now() - interval '30 days';
  delete from public.backup_runs b where b.finished_at < pg_catalog.now() - interval '90 days';
end;
$$;
