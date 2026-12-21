-- Production bootstrap data: first administrator + initial resource catalog.
-- Requirements: FR-WL-001, FR-RES-001, BR-002, BR-004, BR-005, BR-010, BR-013, BR-014
--
-- Run ONLY through the `seed` GitHub Actions workflow (manual dispatch, environment approval):
--   psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 -v superadmin_email="$SUPERADMIN_EMAIL" -f supabase/seed.prod.sql
-- The superadmin e-mail comes from the environment secret SUPERADMIN_EMAIL and is never committed:
-- this repository is public (AGENTS.md rule 4, NFR-SEC-006).
--
-- Idempotent: safe to run again. Existing resources and opening hours are never overwritten, so
-- values an admin has edited in the app are kept. The superadmin entry is (re)activated as admin.
--
-- Resource values follow docs/requirements/06-business-rules.md as far as the current schema allows.
-- Known gaps until the resource model migration lands (see 03-resource-catalog.md):
--   * minimum duration 15 min (schema minimum slot), approved value is 10 min (BR-002, BR-015)
--   * sauna is exclusive / 1 place, approved is exclusive_or_shared / 4 places (BR-014, BR-017)
--   * sauna lead time 60 min (BR-019) is not stored
--   * pool (unlimited, shared, season 1 May – 30 Sep, BR-020) is not seeded
-- Check-in is optional (BR-010, ADR-0011), so requires_checkin = false: no no-show release (BR-011).
-- Never put real coordinates of the complex here; admins set the geofence in the app.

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
  (key, category, booking_mode, capacity, slot_minutes, min_minutes, max_minutes, advance_days,
   requires_checkin, allow_parallel_booking, sort_order, name)
values
  ('bike-1', 'fitness', 'exclusive', 1, 15, 15, 60, 30, false, false, 10,
   '{"hu":"Szobakerékpár (bal)","en":"Fitness bicycle (left)","de":"Heimtrainer (links)","fr":"Vélo d''appartement (gauche)","es":"Bicicleta estática (izquierda)"}'),
  ('bike-2', 'fitness', 'exclusive', 1, 15, 15, 60, 30, false, false, 11,
   '{"hu":"Szobakerékpár (jobb)","en":"Fitness bicycle (right)","de":"Heimtrainer (rechts)","fr":"Vélo d''appartement (droite)","es":"Bicicleta estática (derecha)"}'),
  ('treadmill-1', 'fitness', 'exclusive', 1, 15, 15, 60, 30, false, false, 20,
   '{"hu":"Futópad (bal)","en":"Treadmill (left)","de":"Laufband (links)","fr":"Tapis de course (gauche)","es":"Cinta de correr (izquierda)"}'),
  ('treadmill-2', 'fitness', 'exclusive', 1, 15, 15, 60, 30, false, false, 21,
   '{"hu":"Futópad (jobb)","en":"Treadmill (right)","de":"Laufband (rechts)","fr":"Tapis de course (droite)","es":"Cinta de correr (derecha)"}'),
  ('elliptical-1', 'fitness', 'exclusive', 1, 15, 15, 60, 30, false, false, 30,
   '{"hu":"Elliptikus tréner","en":"Elliptical trainer","de":"Crosstrainer","fr":"Vélo elliptique","es":"Elíptica"}'),
  ('gym', 'space', 'shared', 5, 15, 15, 90, 30, false, false, 40,
   '{"hu":"Edzőterem","en":"Gym space","de":"Fitnessraum","fr":"Salle de sport","es":"Gimnasio"}'),
  ('relax-room', 'space', 'exclusive', 1, 15, 15, 180, 30, false, true, 50,
   '{"hu":"Közös pihenőszoba","en":"Common relax room","de":"Gemeinschaftsruheraum","fr":"Salle de détente","es":"Sala de relajación"}'),
  ('sauna', 'space', 'exclusive', 1, 15, 15, 120, 30, false, false, 60,
   '{"hu":"Szauna","en":"Sauna","de":"Sauna","fr":"Sauna","es":"Sauna"}'),
  ('bbq', 'outdoor', 'exclusive', 1, 15, 15, 240, 30, false, true, 70,
   '{"hu":"Grillező (kert)","en":"BBQ space (garden)","de":"Grillplatz (Garten)","fr":"Espace barbecue (jardin)","es":"Zona de barbacoa (jardín)"}')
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
    ('bbq', '10:00', '22:00')
  ) as h(key, opens_at, closes_at) on h.key = r.key
  cross join generate_series(1, 7) as d(iso_weekday)
on conflict (resource_id, iso_weekday) do nothing;

commit;
