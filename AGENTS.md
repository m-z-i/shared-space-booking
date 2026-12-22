# AGENTS.md – Shared-Space Booking PWA

Instructions for AI coding agents (GitHub Copilot, Claude, Codex, …) working in this repository.
Read this file fully before making changes.

## Project in one paragraph

A free-to-host PWA that lets residents of a 200-apartment complex reserve shared amenities
(2 bikes, 2 treadmills, 1 elliptical, gym space for 5, relax room, sauna for 4, BBQ, pool). Only whitelisted
e-mails may sign in (Google, Facebook, Microsoft, optional e-mail + password). Admins manage resources and the
whitelist. Location-based check-in releases no-shows. UI in hu (default), en, de, fr, es.

## Source of truth

| What                         | Where                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------- |
| Requirements (FR/NFR/BR IDs) | [docs/requirements/](docs/requirements/README.md)                                |
| Architecture decisions       | [docs/adr/](docs/adr/0001-record-architecture-decisions.md)                      |
| Open questions               | [docs/requirements/14-open-questions.md](docs/requirements/14-open-questions.md) |
| DB schema                    | `supabase/migrations/*.sql`                                                      |

If a request conflicts with a requirement or ADR, **stop and point out the conflict** instead of
silently deviating. Do not invent business-rule values – use `06-business-rules.md` or ask.

## Tech stack

React 19 · TypeScript strict · Vite · Tailwind CSS v4 · shadcn/ui (Radix) · TanStack Router & Query ·
react-hook-form + zod · i18next · vite-plugin-pwa (injectManifest) · Supabase (Postgres, Auth, RLS,
Edge Functions/Deno, pg_cron) · Vitest + Testing Library + MSW · Playwright + axe · pgTAP ·
Cloudflare Pages · npm.

## Commands

| Task                            | Command                                                         |
| ------------------------------- | --------------------------------------------------------------- |
| Install                         | `npm ci`                                                        |
| Dev server                      | `npm run dev`                                                   |
| Lint / fix                      | `npm run lint` / `npm run lint:fix`                             |
| Format                          | `npm run format`                                                |
| Type check                      | `npm run typecheck`                                             |
| Unit tests                      | `npm test` (single file: `npx vitest run path/to/file.test.ts`) |
| E2E tests                       | `npm run test:e2e` (needs `npx playwright install` once)        |
| i18n key check                  | `npm run i18n:check`                                            |
| Requirement trace               | `npm run trace`                                                 |
| Generate / check AI adapters    | `npm run harness:generate` / `npm run harness:check`            |
| Local Supabase (Docker)         | `npm run db:start` / `npm run db:stop`                          |
| Apply migrations + seed locally | `npm run db:reset`                                              |
| DB tests (pgTAP, Docker)        | `npm run test:db`                                               |
| DB tests without Docker         | `npm run test:db:lite` (PGlite + pgTAP, Supabase stubs)         |
| Regenerate DB types             | `npm run db:types` (needs local Supabase)                       |
| Unused code report (advisory)   | `npm run knip`                                                  |
| Fast local quality gate         | `npm run check` (lint, types, unit, db-lite, i18n)              |

## Repository layout

```
docs/                 requirements, ADRs, templates
public/               static assets, _headers (CSP), _redirects, icons
src/
  app/                router, providers, layout shell
  components/ui/      shadcn/ui primitives (generated style, editable)
  features/<name>/    feature slices: components, hooks, api.ts, model.ts, *.test.tsx
  i18n/               i18next setup
  lib/                supabase client, utils, database.types.ts (generated)
  locales/<lng>/      translation JSON per namespace (hu, en, de, fr, es)
  sw.ts               service worker (precache + push)
supabase/
  migrations/         timestamped SQL migrations (immutable once merged)
  tests/              pgTAP tests (*.test.sql)
  functions/          Edge Functions (Deno)
  seed.sql            local/dev seed data – fake e-mails only
e2e/                  Playwright specs
scripts/              repo tooling (i18n check, trace, hooks)
.github/              agents, prompts, skills, instructions, hooks, workflows
```

## Non-negotiable rules

1. **Security first (OWASP Top 10).** All authorisation and business rules live in Postgres
   (RLS + `SECURITY DEFINER` functions with `set search_path = ''`). The client is untrusted.
2. **RLS on every table.** A new table without `enable row level security` and policies is a bug.
3. **Reservations are written only via RPC** (`create_reservation`, `quick_start`, `extend_reservation`,
   `modify_reservation`, `cancel_reservation`, `check_in`, `check_out`, `accept_waitlist_offer`). Never grant
   INSERT/UPDATE on `reservations` or `waitlist_entries` to `authenticated`.
4. **Public repo:** never commit secrets, `.env*` files (except `.env.example`), real e-mail
   addresses, real coordinates of the complex, or database dumps.
5. **Never persist raw GPS coordinates** (NFR-PRIV-002).
6. **No hard-coded UI strings.** Every user-visible text goes through `t()` and must exist in all
   5 locales (`npm run i18n:check`).
7. **Migrations are append-only.** Never edit a merged migration; add a new one. Regenerate types after schema changes.
   _Pre-go-live exception (owner decision, 2026-12-22):_ no environment holds real data yet, so the
   MVP phases rewrite the existing migrations in place. The rule applies without exception from the
   first production deployment; until then, a changed migration needs a one-off reset of the dev
   project by the owner (agents never reset remote databases, rule 10).
8. **Accessibility:** semantic HTML, labels, focus management, 44 px touch targets, no colour-only status.
9. **Free tier:** do not add paid services or features that break the free-tier budget (see
   `docs/requirements/08-architecture-hosting.md`). Prefer push over e-mail.
10. **Never** run destructive commands against remote environments (`supabase db push`,
    `supabase db reset --linked`, `git push --force`). Production changes go through CI workflows.

## Definition of done

- [ ] Change traces to requirement IDs (commit/PR body lists `FR-…`/`NFR-…`/`BR-…`).
- [ ] Tests added/updated; test names include the requirement ID, e.g. `it('[FR-BOOK-002] rejects overlapping booking', …)`.
- [ ] `npm run check` passes (lint, typecheck, unit tests, i18n).
- [ ] DB changes: migration + pgTAP test + `npm run db:types`; RLS policies reviewed.
- [ ] UI changes: works at 360 px and 1280 px, keyboard accessible, all 5 locales.
- [ ] Docs updated when behaviour or decisions change (requirement status, ADR, open questions).
- [ ] Harness changes work with both Copilot and Claude Code; generated adapters are current.

## Conventions

- **Commits:** Conventional Commits (`feat(booking): … [FR-BOOK-002]`), enforced by commitlint.
- **Naming:** `PascalCase` components, `camelCase` functions, `kebab-case` file names except
  components (`BookingCard.tsx`). SQL: `snake_case`, plural table names.
- **Imports:** use the `@/` alias for `src/`.
- **Data fetching:** TanStack Query with query keys from `src/features/<name>/api.ts`; never call
  Supabase directly inside components.
- **Errors from RPC:** map Postgres error codes `SSB01…` to i18n keys `errors.SSB01…`.
- **Dates:** store/transmit ISO `timestamptz`; display with the `@/lib/datetime` helpers in the complex timezone (`settings.timezone`, default `Europe/Budapest`).

## Agent workflow

Custom agents are authored in `.github/agents/`: **requirements-analyst → architect → implementer →
test-engineer → reviewer** (with Copilot handoffs), plus **ux-reviewer** for visual/a11y checks.
Claude agents in `.claude/agents/` are generated from the same definitions.
Reusable workflows are authored in `.github/prompts/` (`/new-feature`, `/db-migration`, …);
generated workflow skills and shared domain skills live in `.claude/skills/`, discovered by both
clients. Scoped rules in `.github/instructions/` generate Claude rules in `.claude/rules/`.
Both clients use the single hook configuration in `.claude/settings.json` and shared scripts in
`scripts/hooks/`. MCP servers are configured in the portable root `.mcp.json`.

### Adding harness content

- ALL new harness content must support both Copilot and Claude Code, independently authenticated
  with the developer's own subscription. Never require API billing or a particular model.
- Author instructions, agent roles and workflows once in the locations above. Keep client-specific
  metadata and argument conversion in `scripts/harness.mjs`; never edit generated adapters.
- Shared skills use portable metadata and instructions. Do not embed client-specific variables,
  dynamic shell injection, tool IDs or permission bypasses; extend and test adapters when necessary.
- Preserve equivalent role boundaries, approval steps and security safeguards across clients.
- Run `npm run harness:generate`, `npm run harness:check` and focused tests after adding content.
  Unknown metadata, unmapped capabilities, missing adapters, duplicate sources and drift must fail,
  not silently reduce functionality. See the README harness contributor checklist.

## Environment notes

- Docker is needed for `supabase start` / `npm run test:db` / `npm run db:types`. Without Docker,
  run `npm run test:db:lite` (same migrations, seed and pgTAP files on PGlite with stubbed
  pg_cron/pg_net/vault/Auth) and state in your summary that the real `supabase test db` will run
  in CI. Never claim a suite passed when it did not run.
- Playwright browsers may fail to download behind corporate proxies; then e2e tests run only in CI.
- npm scripts must not rely on `&&`, pipes or `>` redirection (some machines use PowerShell 5.1 as
  npm `script-shell`). Use `run-s` (npm-run-all2) or a Node script in `scripts/`.
- Workspace hooks require a trusted workspace and enabled client hook support. Commands containing
  force-push, `--no-verify`, remote `supabase db push`/reset or `.env` reads are denied or require
  confirmation. Verify hook discovery in a new session; instructions alone do not enforce safety.
- Use the Supabase MCP server only against the **dev** project (read-only).
