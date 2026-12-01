-- Local / dev seed data. FAKE data only – this repository is public (NFR-SEC-006).
-- Applied by `npm run db:reset`. Never run against production.

-- ---------------------------------------------------------------------------
-- Settings: fake geofence (somewhere in Hungary, not the real complex)
-- ---------------------------------------------------------------------------
update public.settings
   set geofence_lat = 47.0, geofence_lng = 19.0, geofence_radius_m = 150
 where id;

-- ---------------------------------------------------------------------------
-- Whitelist
-- ---------------------------------------------------------------------------
insert into public.allowed_emails (email, label, role, active) values
  ('admin@example.com',    'Committee',          'admin',  true),
  ('tenant1@example.com',  'Building A / 1st',   'tenant', true),
  ('tenant2@example.com',  'Building B / 3rd',   'tenant', true),
  ('inactive@example.com', 'Moved out',          'tenant', false);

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
  (key, category, booking_mode, capacity, slot_minutes, min_minutes, max_minutes, advance_days,
   requires_checkin, allow_parallel_booking, sort_order, name)
values
  ('bike-1', 'fitness', 'exclusive', 1, 30, 30, 60, 7, true, false, 10,
   '{"hu":"Szobakerékpár 1","en":"Fitness bicycle 1","de":"Heimtrainer 1","fr":"Vélo d''appartement 1","es":"Bicicleta estática 1"}'),
  ('bike-2', 'fitness', 'exclusive', 1, 30, 30, 60, 7, true, false, 11,
   '{"hu":"Szobakerékpár 2","en":"Fitness bicycle 2","de":"Heimtrainer 2","fr":"Vélo d''appartement 2","es":"Bicicleta estática 2"}'),
  ('treadmill-1', 'fitness', 'exclusive', 1, 30, 30, 60, 7, true, false, 20,
   '{"hu":"Futópad 1","en":"Treadmill 1","de":"Laufband 1","fr":"Tapis de course 1","es":"Cinta de correr 1"}'),
  ('treadmill-2', 'fitness', 'exclusive', 1, 30, 30, 60, 7, true, false, 21,
   '{"hu":"Futópad 2","en":"Treadmill 2","de":"Laufband 2","fr":"Tapis de course 2","es":"Cinta de correr 2"}'),
  ('elliptical-1', 'fitness', 'exclusive', 1, 30, 30, 60, 7, true, false, 30,
   '{"hu":"Elliptikus tréner","en":"Elliptical trainer","de":"Crosstrainer","fr":"Vélo elliptique","es":"Elíptica"}'),
  ('gym', 'space', 'shared', 5, 30, 60, 90, 7, true, false, 40,
   '{"hu":"Edzőterem","en":"Gym space","de":"Fitnessraum","fr":"Salle de sport","es":"Gimnasio"}'),
  ('relax-room', 'space', 'exclusive', 1, 60, 60, 180, 14, true, true, 50,
   '{"hu":"Közös pihenőszoba","en":"Common relax room","de":"Gemeinschaftsruheraum","fr":"Salle de détente","es":"Sala de relajación"}'),
  ('sauna', 'space', 'exclusive', 1, 30, 90, 120, 7, true, false, 60,
   '{"hu":"Szauna","en":"Sauna","de":"Sauna","fr":"Sauna","es":"Sauna"}'),
  ('bbq', 'outdoor', 'exclusive', 1, 60, 120, 240, 30, false, true, 70,
   '{"hu":"Grillező (kert)","en":"BBQ space (garden)","de":"Grillplatz (Garten)","fr":"Espace barbecue (jardin)","es":"Zona de barbacoa (jardín)"}');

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
    ('bbq', '10:00', '22:00')
  ) as h(key, opens_at, closes_at) on h.key = r.key
  cross join generate_series(1, 7) as d(iso_weekday);
