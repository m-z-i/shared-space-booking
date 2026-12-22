-- Test setup: installs pgTAP and the `tests` helper schema.
-- Intentionally NOT wrapped in a transaction so the helpers persist for the following files.
create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated;

-- Resolve a user id by e-mail (definer: callable while impersonating `authenticated`).
create or replace function tests.user_id(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u where u.email = lower(p_email);
$$;

-- Impersonate a user for RLS tests (role `authenticated` + JWT claims). Transaction-local.
create or replace function tests.authenticate_as(p_email text)
returns void
language plpgsql
as $$
declare
  v_id uuid := tests.user_id(p_email);
begin
  if v_id is null then
    raise exception 'test user % not found', p_email;
  end if;
  perform set_config('role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_id, 'email', lower(p_email), 'role', 'authenticated')::text,
    true
  );
end;
$$;

-- Back to the session user (postgres) without claims.
create or replace function tests.clear_authentication()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'none', true);
end;
$$;

-- Create an auth user + whitelist entry (call as postgres).
create or replace function tests.create_tenant(p_email text, p_role public.app_role default 'tenant')
returns uuid
language plpgsql
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  insert into public.allowed_emails (email, role, apartment_code)
  values (lower(p_email), p_role, case when p_role = 'tenant' then 'T' || lpad((abs(hashtext(lower(p_email))) % 10000)::text, 4, '0') end)
  on conflict (email) do nothing;
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', lower(p_email),
          '{"provider":"email","providers":["email"]}', '{}', now(), now());
  return v_id;
end;
$$;

-- Local wall-clock time in the complex timezone, `p_days` from today.
create or replace function tests.local_ts(p_days integer, p_time text)
returns timestamptz
language sql
stable
as $$
  select (((now() at time zone 'Europe/Budapest')::date + p_days) + p_time::time) at time zone 'Europe/Budapest';
$$;

create or replace function tests.resource_id(p_key text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.id from public.resources r where r.key = p_key;
$$;

grant execute on all functions in schema tests to anon, authenticated;

select plan(1);
select pass('test helpers installed');
select * from finish();
