-- Local / dev seed data. FAKE data only – this repository is public (NFR-SEC-006).
-- Applied by `npm run db:reset`. Never run against production.

-- ---------------------------------------------------------------------------
-- Whitelist
-- ---------------------------------------------------------------------------
insert into public.allowed_emails (email, apartment_code, label, role, active) values
  ('admin@example.com',    null,   'Committee',          'admin',  true),
  ('tenant1@example.com',  'A12',  'Building A / 1st',   'tenant', true),
  ('tenant2@example.com',  'B34',  'Building B / 3rd',   'tenant', true),
  ('inactive@example.com', 'C56',  'Moved out',          'tenant', false);

-- ---------------------------------------------------------------------------
-- Local password users for e2e tests (password: password123). OAuth is never automated.
-- outsider@example.com exists in auth but is NOT whitelisted.
-- ---------------------------------------------------------------------------
do $$
declare
  v_user record;
begin
  for v_user in
    select * from (values
      ('00000000-0000-4000-8000-000000000001'::uuid, 'admin@example.com',    'Admin',    'hu'),
      ('00000000-0000-4000-8000-000000000002'::uuid, 'tenant1@example.com',  'Anna',     'hu'),
      ('00000000-0000-4000-8000-000000000003'::uuid, 'tenant2@example.com',  'Gábor',    'en'),
      ('00000000-0000-4000-8000-000000000004'::uuid, 'inactive@example.com', 'Inactive', 'hu'),
      ('00000000-0000-4000-8000-000000000005'::uuid, 'outsider@example.com', 'Outsider', 'en')
    ) as t(id, email, name, locale)
  loop
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_user.id, 'authenticated', 'authenticated', v_user.email,
      extensions.crypt('password123', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', v_user.name, 'locale', v_user.locale),
      now(), now(), '', '', '', ''
    );

    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), v_user.id, v_user.id::text,
      jsonb_build_object('sub', v_user.id::text, 'email', v_user.email, 'email_verified', true),
      'email', now(), now(), now()
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Resources (docs/requirements/03-resource-catalog.md, 06-business-rules.md)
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
   '{"hu":"Medence","en":"Swimming pool","de":"Schwimmbad","fr":"Piscine","es":"Piscina"}');

-- Opening hours for all 7 weekdays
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
  cross join generate_series(1, 7) as d(iso_weekday);

-- Cleaning windows (FR-RES-006): gym Monday 09:00-09:30, sauna Monday 13:00-14:00
insert into public.resource_cleaning_windows (resource_id, iso_weekday, starts_at, ends_at)
select r.id, 1, c.starts_at, c.ends_at
  from public.resources r
  join (values ('gym', '09:00'::time, '09:30'::time), ('sauna', '13:00', '14:00')) as c(key, starts_at, ends_at)
    on c.key = r.key;
