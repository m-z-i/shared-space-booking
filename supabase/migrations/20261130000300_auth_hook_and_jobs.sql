-- Auth hook (whitelist), scheduled jobs, notification dispatch trigger, retention.
-- Requirements: FR-AUTH-003, FR-NOTIF-007, NFR-COST-003, NFR-RET-001
-- ADRs: ADR-0005, ADR-0009

-- ---------------------------------------------------------------------------
-- Custom Access Token hook                                      ADR-0005
-- Rejects token issuance for non-whitelisted e-mails, adds `app_role` claim.
-- ---------------------------------------------------------------------------
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_claims jsonb := event -> 'claims';
  v_email  text := lower(btrim(coalesce(v_claims ->> 'email', '')));
  v_role   public.app_role;
begin
  select a.role into v_role
    from public.allowed_emails a
   where a.email = v_email and a.active;

  if v_role is null then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'Access is limited to residents of the complex.'
      )
    );
  end if;

  v_claims := jsonb_set(v_claims, '{app_role}', to_jsonb(v_role));
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
grant select on table public.allowed_emails to supabase_auth_admin;

create policy allowed_emails_auth_admin_select on public.allowed_emails
  for select to supabase_auth_admin using (true);

-- ---------------------------------------------------------------------------
-- Orphan auth users (non-whitelisted OAuth sign-ins never get a token)
-- ---------------------------------------------------------------------------
create or replace function public.cleanup_orphan_users()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from auth.users u
   where u.created_at < pg_catalog.now() - interval '24 hours'
     and not exists (
       select 1 from public.allowed_emails a where a.email = lower(btrim(u.email))
     );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Retention                                                     NFR-RET-001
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
end;
$$;

-- ---------------------------------------------------------------------------
-- Notification dispatch trigger                                 ADR-0009
-- Calls the Edge Function only when due rows exist (saves invocations).
-- Configure once per project (not in git):
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/dispatch-notifications', 'dispatch_url');
--   select vault.create_secret('<random-secret>', 'cron_secret');
-- ---------------------------------------------------------------------------
create extension if not exists pg_net with schema extensions;

create or replace function public.dispatch_due_notifications()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url    text;
  v_secret text;
begin
  if not exists (
    select 1 from public.notification_outbox o
     where o.status = 'pending' and o.send_after <= pg_catalog.now()
  ) then
    return false;
  end if;

  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'dispatch_url';
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'cron_secret';
  if v_url is null or v_secret is null then
    return false;
  end if;

  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  return true;
end;
$$;

-- Claim due outbox rows for the dispatcher (service role only).
create or replace function public.claim_due_notifications(p_limit integer default 50)
returns setof public.notification_outbox
language sql
security definer
set search_path = ''
as $$
  update public.notification_outbox o
     set status = 'sending', attempts = o.attempts + 1
   where o.id in (
     select d.id from public.notification_outbox d
      where d.status = 'pending' and d.send_after <= pg_catalog.now()
      order by d.critical desc, d.send_after
      limit least(greatest(p_limit, 1), 200)
      for update skip locked
   )
  returning o.*;
$$;

-- E-mails sent today (complex timezone) for the budget guard (FR-NOTIF-007).
create or replace function public.emails_sent_today()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.notification_outbox o, public.settings s
   where s.id
     and o.channel = 'email'
     and o.status = 'sent'
     and (o.sent_at at time zone s.timezone)::date = (pg_catalog.now() at time zone s.timezone)::date;
$$;

revoke all on function public.claim_due_notifications(integer) from public, anon, authenticated;
revoke all on function public.emails_sent_today() from public, anon, authenticated;
grant execute on function public.claim_due_notifications(integer) to service_role;
grant execute on function public.emails_sent_today() to service_role;
grant select, update on public.notification_outbox to service_role;
grant select, delete on public.push_subscriptions to service_role;
grant select on public.profiles, public.reservations, public.resources, public.settings to service_role;

-- ---------------------------------------------------------------------------
-- Scheduled jobs (pg_cron)                                      NFR-COST-003
-- ---------------------------------------------------------------------------
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('reservation-lifecycle', '* * * * *', 'select public.process_reservation_lifecycle()');
select cron.schedule('dispatch-notifications', '* * * * *', 'select public.dispatch_due_notifications()');
select cron.schedule('cleanup-orphan-users', '15 3 * * *', 'select public.cleanup_orphan_users()');
select cron.schedule('retention', '30 3 * * *', 'select public.apply_retention()');
