# Feature spec – <Feature name>

- **Requirements:** FR-…, NFR-…, BR-…
- **ADRs:** ADR-…
- **Author / date:**

## Goal

<User-visible outcome in one paragraph.>

## UX flow

1. …

## Data & API

| Change    | Details                                                                |
| --------- | ---------------------------------------------------------------------- |
| Migration | `supabase/migrations/<timestamp>_<name>.sql` – tables/columns/policies |
| RPC       | `public.<function>(args) returns …` – errors raised                    |
| Client    | `src/features/<feature>/api.ts` – query keys                           |

## Security

- RLS policies: …
- Abuse cases: …

## i18n keys

`<namespace>.<key>` – added to all 5 locales.

## Tests

| Level | Test                                  | Covers |
| ----- | ------------------------------------- | ------ |
| pgTAP | `supabase/tests/<name>.test.sql`      | FR-…   |
| Unit  | `src/features/<feature>/*.test.ts(x)` | FR-…   |
| E2E   | `e2e/<name>.spec.ts`                  | FR-…   |

## Out of scope / follow-ups
