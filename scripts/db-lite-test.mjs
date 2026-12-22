#!/usr/bin/env node
// Docker-free database test runner (`npm run test:db:lite`).
// Applies supabase/migrations + seed.sql to PGlite (Postgres compiled to WASM) with a minimal stub of
// the Supabase platform (roles, auth.uid()/auth.jwt(), vault, pg_net, pg_cron) and runs the pgTAP files.
// Fast feedback for agents/machines without Docker. CI still runs the real `supabase test db`.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { pgtap } from '@electric-sql/pglite-pgtap';

const root = path.resolve(import.meta.dirname, '..');
const filter = process.argv[2];

const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role supabase_auth_admin nologin;
grant anon, authenticated, service_role to postgres;
create schema extensions; create schema auth; create schema vault; create schema net; create schema cron;
create extension pgcrypto with schema extensions;
create table auth.users (
  instance_id uuid, id uuid primary key, aud text, role text, email text, encrypted_password text,
  email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb,
  created_at timestamptz, updated_at timestamptz, confirmation_token text, email_change text,
  email_change_token_new text, recovery_token text
);
create table auth.identities (
  id uuid, user_id uuid references auth.users on delete cascade, provider_id text, identity_data jsonb,
  provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz
);
create function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid $$;
grant usage on schema auth, extensions to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
create view vault.decrypted_secrets as select null::text as name, null::text as decrypted_secret where false;
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int)
  returns bigint language sql as $$ select 1::bigint $$;
create function cron.schedule(name text, schedule text, command text)
  returns bigint language sql as $$ select 1::bigint $$;
grant usage on schema public to anon, authenticated, service_role;
set search_path to "$user", public, extensions;
`;

/** Extensions not available in PGlite are stubbed above. */
const adapt = (sql) =>
  sql
    .replace(/create extension if not exists pg_net[^;]*;/gi, '-- pg_net: stubbed')
    .replace(/create extension if not exists pg_cron[^;]*;/gi, '-- pg_cron: stubbed');

const listSql = (dir) =>
  readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

const migrationsDir = path.join(root, 'supabase', 'migrations');

/** Fresh PGlite database with the Supabase stub and all migrations applied. */
async function createMigratedDb() {
  const instance = await PGlite.create({ extensions: { btree_gist, pgcrypto, pgtap } });
  await instance.exec(SUPABASE_STUB);
  for (const file of listSql(migrationsDir)) {
    try {
      await instance.exec(adapt(readFileSync(path.join(migrationsDir, file), 'utf8')));
    } catch (error) {
      console.error(`[FAIL] migration ${file}: ${error.message}`);
      process.exit(1);
    }
  }
  return instance;
}

const db = await createMigratedDb();
try {
  await db.exec(readFileSync(path.join(root, 'supabase', 'seed.sql'), 'utf8'));
} catch (error) {
  console.error(`[FAIL] seed.sql: ${error.message}`);
  process.exit(1);
}
console.log('[ok] migrations + seed applied');

let passed = 0;
let failed = 0;
const testsDir = path.join(root, 'supabase', 'tests');
for (const file of listSql(testsDir)) {
  if (filter && !file.includes(filter) && !file.startsWith('000_')) continue;
  // Each pg_prove file runs in its own session; emulate by dropping pgTAP's temp state.
  await db.exec('discard temp');
  let results;
  try {
    results = await db.exec(adapt(readFileSync(path.join(testsDir, file), 'utf8')));
  } catch (error) {
    failed++;
    console.error(`[FAIL] ${file}: ${error.message}`);
    await db.exec('rollback').catch(() => {});
    continue;
  }
  const lines = results
    .flatMap((r) => r.rows.flatMap((row) => Object.values(row)))
    .filter((v) => typeof v === 'string')
    .flatMap((v) => v.split('\n'));
  let fileFailed = 0;
  for (const line of lines) {
    // A wrong plan fails under pg_prove (supabase test db) too: "# Looks like you planned 25 tests but ran 26".
    if (line.startsWith('not ok') || line.startsWith('# Looks like you planned')) {
      fileFailed++;
      console.error(`  ${line}`);
    } else if (line.startsWith('ok')) {
      passed++;
    } else if (line.startsWith('#') && fileFailed > 0) {
      console.error(`  ${line}`);
    }
  }
  failed += fileFailed;
  console.log(`${fileFailed ? '[FAIL]' : '[ok]'} ${file}`);
}

// Production bootstrap (supabase/seed.prod.sql) on an empty database, applied twice (idempotent).
// psql substitutes :'superadmin_email' in the seed workflow; a fake address is used here.
if (!filter) {
  const prodSeedFor = (literal) =>
    readFileSync(path.join(root, 'supabase', 'seed.prod.sql'), 'utf8').replace(":'superadmin_email'", literal);
  const prodSeed = prodSeedFor("'  Superadmin@Example.com '");
  const prod = await createMigratedDb();
  let seedFailed = 0;
  const check = async (label, sql, expected) => {
    const { rows } = await prod.query(sql);
    if (JSON.stringify(rows) === JSON.stringify(expected)) {
      passed++;
    } else {
      seedFailed++;
      console.error(`  not ok - ${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(rows)}`);
    }
  };
  try {
    await prod.exec(prodSeed);
    await prod.exec("update public.resources set max_minutes = 45 where key = 'bike-1'");
    await prod.exec(prodSeed);
    await check(
      '[FR-WL-001] [FR-WL-005] seed.prod.sql whitelists the normalised superadmin as admin',
      'select email, role, active from public.allowed_emails',
      [{ email: 'superadmin@example.com', role: 'admin', active: true }],
    );
    await check(
      '[FR-RES-001] seed.prod.sql creates the 10 catalog resources',
      'select count(*)::int as n from public.resources',
      [{ n: 10 }],
    );
    await check(
      '[BR-004] seed.prod.sql creates opening hours for all 7 weekdays',
      'select count(*)::int as n from public.resource_opening_hours',
      [{ n: 70 }],
    );
    await check(
      '[BR-014] seed.prod.sql seeds the sauna as exclusive_or_shared and the pool as unlimited',
      "select key, booking_mode, capacity, lead_minutes, season_start, season_end, overlaps_any from public.resources where key in ('sauna', 'pool') order by key",
      [
        {
          key: 'pool',
          booking_mode: 'shared',
          capacity: null,
          lead_minutes: 0,
          season_start: '05-01',
          season_end: '09-30',
          overlaps_any: true,
        },
        {
          key: 'sauna',
          booking_mode: 'exclusive_or_shared',
          capacity: 4,
          lead_minutes: 60,
          season_start: null,
          season_end: null,
          overlaps_any: false,
        },
      ],
    );
    await check(
      '[FR-RES-001] seed.prod.sql keeps admin-edited resource values on re-run',
      "select max_minutes from public.resources where key = 'bike-1'",
      [{ max_minutes: 45 }],
    );
    await check('[NFR-SEC-006] seed.prod.sql creates no auth users', 'select count(*)::int as n from auth.users', [
      { n: 0 },
    ]);
  } catch (error) {
    seedFailed++;
    console.error(`  not ok - seed.prod.sql: ${error.message}`);
  }
  try {
    await prod.exec(prodSeedFor("''"));
    seedFailed++;
    console.error('  not ok - [FR-WL-001] seed.prod.sql rejects a missing superadmin e-mail');
  } catch {
    passed++;
    await prod.exec('rollback').catch(() => {});
  }
  failed += seedFailed;
  console.log(`${seedFailed ? '[FAIL]' : '[ok]'} seed.prod.sql`);
}

console.log(`\npgTAP (PGlite): ${passed} passed, ${failed} failed`);
console.log('Note: platform features (pg_cron, pg_net, vault, real Auth) are stubbed - CI runs `supabase test db`.');
process.exit(failed > 0 ? 1 : 0);
