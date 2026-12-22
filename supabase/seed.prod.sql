-- Production bootstrap data: first administrator + initial resource catalog.
-- Requirements: FR-WL-001, FR-RES-001, BR-002, BR-004, BR-005, BR-013, BR-014, BR-019, BR-020
--
-- Run ONLY through the `seed` GitHub Actions workflow (manual dispatch, environment approval):
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -v superadmin_email="$SUPERADMIN_EMAIL" -f supabase/seed.prod.sql
-- The superadmin e-mail comes from the environment secret SUPERADMIN_EMAIL and is never committed:
-- this repository is public (AGENTS.md rule 4, NFR-SEC-006).
--
-- Idempotent: safe to run again. Existing resources and opening hours are never overwritten, so
-- values an admin has edited in the app are kept. The superadmin entry is (re)activated as admin.
--
-- Resource values follow 03-resource-catalog.md and the defaults in 06-business-rules.md.

begin;

-- ---------------------------------------------------------------------------
-- Superadmin (whitelist, role admin)
-- ---------------------------------------------------------------------------
select pg_catalog.set_config('ssb.superadmin_email', pg_catalog.lower(pg_catalog.btrim(:'superadmin_email')), true);

do $$
declare
  v_email text := pg_catalog.current_setting('ssb.superadmin_email', true);
begin
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'superadmin_email is missing or not a valid e-mail address';
  end if;

  insert into public.allowed_emails (email, label, role, active, note)
  values (v_email, 'Superadmin', 'admin', true, 'Initial administrator (seed.prod.sql)')
  on conflict (email) do update
    set role = 'admin', active = true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Resources (03-resource-catalog.md, 06-business-rules.md)
-- ---------------------------------------------------------------------------
insert into public.resources
  (key, category, booking_mode, capacity, min_minutes, max_minutes, advance_days, lead_minutes,
   season_start, season_end, allow_parallel_booking, overlaps_any, sort_order, name)
values
  ('bike-1', 'fitness', 'exclusive', 1, 10, 60, 30, 0, null, null, false, false, 10,
   '{"hu":"Szobakerékpár (bal)","en":"Fitness bicycle (left)","de":"Heimtrainer (links)","fr":"Vélo d''appartement (gauche)","es":"Bicicleta estática (izquierda)"}'),
  ('bike-2', 'fitness', 'exclusive', 1, 10, 60, 30, 0, null, null, false, false, 11,
   '{"hu":"Szobakerékpár (jobb)","en":"Fitness bicycle (right)","de":"Heimtrainer (rechts)","fr":"Vélo d''appartement (droite)","es":"Bicicleta estática (derecha)"}'),
  ('treadmill-1', 'fitness', 'exclusive', 1, 10, 60, 30, 0, null, null, false, false, 20,
   '{"hu":"Futópad (bal)","en":"Treadmill (left)","de":"Laufband (links)","fr":"Tapis de course (gauche)","es":"Cinta de correr (izquierda)"}'),
  ('treadmill-2', 'fitness', 'exclusive', 1, 10, 60, 30, 0, null, null, false, false, 21,
   '{"hu":"Futópad (jobb)","en":"Treadmill (right)","de":"Laufband (rechts)","fr":"Tapis de course (droite)","es":"Cinta de correr (derecha)"}'),
  ('elliptical-1', 'fitness', 'exclusive', 1, 10, 60, 30, 0, null, null, false, false, 30,
   '{"hu":"Elliptikus tréner","en":"Elliptical trainer","de":"Crosstrainer","fr":"Vélo elliptique","es":"Elíptica"}'),
  ('gym', 'space', 'shared', 5, 10, 90, 30, 0, null, null, false, false, 40,
   '{"hu":"Edzőterem","en":"Gym space","de":"Fitnessraum","fr":"Salle de sport","es":"Gimnasio"}'),
  ('relax-room', 'space', 'exclusive', 1, 10, 180, 30, 0, null, null, true, false, 50,
   '{"hu":"Közös pihenőszoba","en":"Common relax room","de":"Gemeinschaftsruheraum","fr":"Salle de détente","es":"Sala de relajación"}'),
  ('sauna', 'space', 'exclusive_or_shared', 4, 10, 120, 30, 60, null, null, false, false, 60,
   '{"hu":"Szauna","en":"Sauna","de":"Sauna","fr":"Sauna","es":"Sauna"}'),
  ('bbq', 'outdoor', 'exclusive', 1, 10, 240, 30, 0, null, null, true, false, 70,
   '{"hu":"Grillező (kert)","en":"BBQ space (garden)","de":"Grillplatz (Garten)","fr":"Espace barbecue (jardin)","es":"Zona de barbacoa (jardín)"}'),
  ('pool', 'outdoor', 'shared', null, 10, 120, 30, 0, '05-01', '09-30', false, true, 80,
   '{"hu":"Medence","en":"Swimming pool","de":"Schwimmbad","fr":"Piscine","es":"Piscina"}')
on conflict (key) do nothing;

-- Opening hours, all 7 weekdays (BR-004). Existing rows are kept.
insert into public.resource_opening_hours (resource_id, iso_weekday, opens_at, closes_at)
select r.id, d.iso_weekday, h.opens_at, h.closes_at
  from public.resources r
  join (values
    ('bike-1', '06:00'::time, '22:00'::time),
    ('bike-2', '06:00', '22:00'),
    ('treadmill-1', '06:00', '22:00'),
    ('treadmill-2', '06:00', '22:00'),
    ('elliptical-1', '06:00', '22:00'),
    ('gym', '06:00', '22:00'),
    ('relax-room', '08:00', '22:00'),
    ('sauna', '14:00', '22:00'),
    ('bbq', '10:00', '22:00'),
    ('pool', '08:00', '20:00')
  ) as h(key, opens_at, closes_at) on h.key = r.key
  cross join generate_series(1, 7) as d(iso_weekday)
on conflict (resource_id, iso_weekday) do nothing;

commit;
