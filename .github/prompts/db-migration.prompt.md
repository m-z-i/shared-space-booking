---
description: 'Create a new Supabase migration with RLS policies, SECURITY DEFINER RPCs and pgTAP tests.'
argument-hint: 'What the migration should do'
agent: implementer
---

Create a database migration for: **${input:change:describe the schema change}**

Follow the `supabase-rls-migration` skill and [database instructions](../instructions/database.instructions.md):

1. `npx supabase migration new <snake_name>` (never edit existing migrations).
2. Tables: RLS enabled, explicit policies per role/command, revoke defaults, grants minimal.
3. Functions: `security definer set search_path = ''`, authorisation check, `SSBnn` error codes,
   `revoke … from public, anon`, `grant execute … to authenticated`.
4. pgTAP test file in `supabase/tests/` with positive and negative cases, IDs in descriptions.
5. Run `npm run test:db:lite`; with Docker also `npm run db:reset`, `npm run test:db`, `npm run db:types`. Add new error codes to `src/locales/*/errors.json` and `src/lib/rpc-errors.ts`.
6. Report results (or that Docker is unavailable and CI must verify).
