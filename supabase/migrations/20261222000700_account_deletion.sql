-- A user deletes their own account (GDPR erasure).
-- Requirements: FR-PROF-004, BR-008, BR-018, 12-privacy-gdpr.md
--
-- Running and future reservations are cancelled first, so the time is bookable at once and is
-- offered to the waitlist. Deleting the auth user then cascades: profile, push subscriptions,
-- waitlist entries and pending notifications are deleted; past reservations keep no user
-- (anonymised). The whitelist entry is the admins' to remove (FR-WL-*).

create or replace function public.delete_my_account()
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_res       record;
  v_resources uuid[];
begin
  if v_uid is null or not exists (select 1 from public.profiles p where p.id = v_uid) then
    raise exception using errcode = 'SSB00', message = 'not_allowed';
  end if;

  -- BR-008: free running and future reservations now; cancel_reservation offers them (BR-018).
  for v_res in
    select r.id
      from public.reservations r
     where r.user_id = v_uid and r.status in ('booked', 'checked_in') and upper(r.period) > pg_catalog.now()
     order by lower(r.period)
  loop
    perform public.cancel_reservation(v_res.id, 'account_deleted');
  end loop;

  -- Open offers of this user hold their period; once deleted, the next entry gets it.
  select coalesce(array_agg(distinct w.resource_id), '{}')
    into v_resources
    from public.waitlist_entries w
   where w.user_id = v_uid and w.status = 'offered';

  -- No personal data in the log: the id is all that remains, for the admins' record.
  insert into public.audit_log (actor_id, action, entity, entity_id)
  values (null, 'account_deleted', 'profiles', v_uid::text);

  delete from auth.users where id = v_uid;

  perform public.offer_waitlist(r) from unnest(v_resources) as r;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
