---
description: 'Postgres/Supabase migration rules: RLS on every table, SECURITY DEFINER functions with empty search_path, append-only migrations, pgTAP tests. Use when writing SQL migrations, policies, RPC functions or DB tests.'
applyTo: 'supabase/**/*.sql'
---

# Database conventions (Supabase Postgres)

## Migrations

- New file per change: `supabase/migrations/<YYYYMMDDHHMMSS>_<snake_name>.sql` (create with `npx supabase migration new <name>`).
- **Never edit a migration that is on `main`.** Fix forward with a new migration.
- Idempotency is not required (migrations run once), but must run cleanly on an empty DB via `npm run db:reset`.
- After schema changes: `npm run db:types` and commit `src/lib/database.types.ts`.

## Naming

- `snake_case`; plural tables (`reservations`), singular enum types (`reservation_status`).
- Constraints: `<table>_<column>_<kind>` (e.g. `reservations_period_excl`).

## Security (NFR-SEC-002/003)

- Every table: `alter table … enable row level security;` + explicit policies per command and role.
  Deny-by-default: no policy → no access.
- Policies use helper functions `public.is_allowed()` and `public.is_admin()`; wrap `auth.uid()` as
  `(select auth.uid())` for performance.
- Revoke broad defaults: `revoke all on table … from anon, authenticated;` then grant what is needed.
- Write operations with business rules are `security definer` functions:
  ```sql
  create or replace function public.fn_name(...)
  returns ... language plpgsql security definer set search_path = '' as $$ ... $$;
  revoke all on function public.fn_name(...) from public, anon;
  grant execute on function public.fn_name(...) to authenticated;
  ```
  Fully qualify every object (`public.reservations`, `pg_catalog.now()`), since `search_path` is empty.
- Check authorisation **inside** definer functions (`if not public.is_allowed() then raise …`).
- Raise business errors with stable SQLSTATE codes `SSB01`…`SSB99`:
  `raise exception using errcode = 'SSB03', message = 'outside_opening_hours';`
  Document new codes in `src/locales/*/errors.json`.

## Time

- `timestamptz` and `tstzrange` with `[)` bounds. Convert to local time with
  `(ts at time zone (select timezone from public.settings))` for opening-hour checks.

## Data

- Seed (`supabase/seed.sql`) uses fake addresses only (`*@example.com`). No real coordinates.

## Tests (pgTAP)

- One file per area in `supabase/tests/NNN_<area>.test.sql`, wrapped in `begin; select plan(n); … select * from finish(); rollback;`.
- `000_setup.test.sql` (not rolled back) installs pgTAP and the `tests` helper schema; files run in name order.
- Simulate users with `select tests.authenticate_as('tenant1@example.com');` (sets role `authenticated`
  and JWT claims for a seed user) and reset with `select tests.clear_authentication();`.
- Every RLS policy and every rule (BR-*) needs a positive and a negative test. Prefix descriptions with the requirement ID.
