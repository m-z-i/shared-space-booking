# ADR-0003 – Backend: Supabase

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Need database, authentication with Google/Facebook/Microsoft/e-mail, server-side jobs and
functions – all free, without operating servers.

## Decision

Use **Supabase Free** (Postgres 17, Auth, PostgREST, Realtime, Edge Functions on Deno, pg_cron,
pg_net). Region: EU (Frankfurt). Two projects: `dev` and `prod`.

Local development uses the Supabase CLI (`supabase start`, Docker) with migrations in
`supabase/migrations/` and pgTAP tests in `supabase/tests/`.

## Alternatives considered

- Firebase Spark – Cloud Functions and scheduled backups require the paid Blaze plan.
- PocketBase on Oracle Always Free VM – full control but ops burden (patching, TLS, backups).

## Consequences

- Free projects pause after 7 days without activity → UptimeRobot keep-alive ping on a cheap endpoint.
- No built-in backups on Free → ADR-0008.
- Auth hooks on Free are limited to _Custom Access Token_ and _Send Email_ → ADR-0005.
- Postgres is the single source of truth for business rules (ADR-0006).
