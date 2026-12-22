-- E-mail + password switch enforced at token issuance, and the signed-in user's own account.
-- Requirements: FR-AUTH-003, FR-AUTH-004, FR-AUTH-007, FR-PROF-001
-- ADRs: ADR-0005, ADR-0014

-- ---------------------------------------------------------------------------
-- Custom Access Token hook                                ADR-0005, ADR-0014
-- 1. Only active whitelisted e-mails get a token (unchanged).
-- 2. Users whose e-mail is not confirmed get no token (protects against unverified provider e-mails
--    and e-mail sign-ups that were never confirmed with the code).
-- 3. E-mail based sign-in methods are rejected while settings.email_password_enabled is off.
--    `oauth` and `token_refresh` are unaffected, so residents already signed in stay signed in.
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
  v_method text := coalesce(event ->> 'authentication_method', '');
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

  if not exists (
    select 1 from auth.users u
     where u.id = (event ->> 'user_id')::uuid and u.email_confirmed_at is not null
  ) then
    return jsonb_build_object(
      'error', jsonb_build_object('http_code', 403, 'message', 'E-mail address is not confirmed.')
    );
  end if;

  if v_method in ('password', 'otp', 'magiclink', 'email/signup', 'recovery', 'invite', 'email_change')
     and not coalesce((select s.email_password_enabled from public.settings s where s.id), false) then
    return jsonb_build_object(
      'error', jsonb_build_object('http_code', 403, 'message', 'E-mail sign-in is disabled.')
    );
  end if;

  v_claims := jsonb_set(v_claims, '{app_role}', to_jsonb(v_role));
  return jsonb_set(event, '{claims}', v_claims);
end;
$$;

grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
-- supabase_auth_admin owns auth.users; it only needs the settings row.
grant select on table public.settings to supabase_auth_admin;

create policy settings_auth_admin_select on public.settings
  for select to supabase_auth_admin using (true);

-- ---------------------------------------------------------------------------
-- Sign-in page: is e-mail + password offered?                      FR-AUTH-007
-- Callable without a session; returns only this boolean (ADR-0014).
-- ---------------------------------------------------------------------------
create or replace function public.email_password_enabled()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.email_password_enabled from public.settings s where s.id), false);
$$;

revoke execute on function public.email_password_enabled() from public;
grant execute on function public.email_password_enabled() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Own account                                FR-PROF-001, FR-AUTH-003, FR-AUTH-004
-- Profile plus the admin-managed apartment code and role from the whitelist.
-- No row when the whitelist entry is missing or inactive: the app then signs out.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_account()
returns table (
  id             uuid,
  email          text,
  full_name      text,
  phone          text,
  profile_public boolean,
  locale         text,
  theme          text,
  apartment_code text,
  role           public.app_role
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.email, p.full_name, p.phone, p.profile_public, p.locale, p.theme,
         a.apartment_code, a.role
    from public.profiles p
    join public.allowed_emails a on a.email = p.email and a.active
   where p.id = auth.uid()
     and a.email = public.current_email();
$$;

revoke execute on function public.get_my_account() from public, anon;
grant execute on function public.get_my_account() to authenticated;
