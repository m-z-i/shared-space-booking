# Shared Space Booking

A free-to-host Progressive Web App for the residents of a 200-apartment complex to reserve shared
amenities – 2 fitness bicycles, 2 treadmills, 1 elliptical trainer, the gym space (max. 5 people),
the common relax room, the sauna and the garden BBQ – with location-based check-in, push/e-mail
notifications, an admin area and 5 UI languages (hu, en, de, fr, es).

> Status: **foundation** – requirements, architecture decisions, AI agent harness, database schema
> with business rules + tests, app skeleton and CI. Feature UI is built next (see the roadmap).

## Documentation

| What                                                  | Where                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------- |
| Requirements (FR / NFR / BR), open questions, roadmap | [docs/requirements](docs/requirements/README.md)           |
| Architecture decision records                         | [docs/adr](docs/adr/0001-record-architecture-decisions.md) |
| Instructions for AI agents                            | [AGENTS.md](AGENTS.md)                                     |

## Tech stack (all free tiers)

| Layer         | Choice                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| Frontend      | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui, TanStack Router & Query, i18next, vite-plugin-pwa |
| Backend       | Supabase (Postgres + RLS, Auth, Edge Functions, pg_cron)                                                  |
| Hosting       | Cloudflare Pages (+ R2 for backups)                                                                       |
| E-mail / push | Brevo (300 e-mails/day), Web Push (VAPID)                                                                 |
| CI            | GitHub Actions, CodeQL, Dependabot                                                                        |

Free-tier capacity analysis: [08-architecture-hosting.md](docs/requirements/08-architecture-hosting.md#free-tier-capacity).

## Getting started

Prerequisites: Node.js ≥ 22, npm. Docker is optional (needed only for the full local Supabase stack).

```bash
npm ci
npm run check          # lint, types, unit tests, DB tests (PGlite), i18n
npm run dev            # http://localhost:5173 – shows a setup hint until Supabase is configured
```

With Docker, run the full backend locally:

```bash
npm run db:start       # starts Supabase, applies migrations + seed (fake users, password: password123)
npx supabase status    # copy API URL + anon key into .env.local (see .env.example)
npm run test:db        # pgTAP tests against the real stack
```

## AI agent harness (GitHub Copilot in VS Code)

| Piece           | Location                            | Purpose                                                                                                                                       |
| --------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Always-on rules | `AGENTS.md`                         | Stack, commands, non-negotiables, definition of done                                                                                          |
| Scoped rules    | `.github/instructions/`             | Frontend, database, Edge Functions, tests, i18n, docs                                                                                         |
| Agents          | `.github/agents/`                   | requirements-analyst → architect → implementer → test-engineer → reviewer, ux-reviewer                                                        |
| Prompts         | `.github/prompts/`                  | `/new-feature`, `/add-requirement`, `/db-migration`, `/write-adr`, `/security-review`, `/ui-review`, `/add-translation`, `/release-checklist` |
| Skills          | `.github/skills/`                   | RLS migrations, booking rules, push/PWA, geofence check-in, responsive e2e, i18n, backup/restore                                              |
| Hooks           | `.github/hooks/` + `scripts/hooks/` | Block dangerous commands & secret access, auto-format edits, quality gate before finishing                                                    |
| MCP             | `.vscode/mcp.json`                  | Playwright (browser), Supabase (read-only, dev project), Context7 (docs)                                                                      |

Typical flow: describe a need → **requirements-analyst** writes FR/BR → **architect** plans →
**implementer** builds test-first → **test-engineer** fills gaps → **reviewer** approves.

## Production setup (owner checklist)

1. **Supabase** – create `dev` and `prod` projects (EU region). In each:
   - Auth → Providers: enable Google, Facebook, Azure (Microsoft, tenant `common`) and Email.
   - Auth → Hooks: _Custom Access Token_ → `public.custom_access_token_hook`; _Send Email_ → Edge
     Function `auth-send-email` (copy the hook secret).
   - Auth → URL configuration: site URL = the Cloudflare Pages URL.
   - Vault: `dispatch_url` (= `https://<ref>.supabase.co/functions/v1/dispatch-notifications`) and
     `cron_secret` (random string, same as Edge secret `CRON_SECRET`).
   - Edge Function secrets from `supabase/functions/.env.example`; deploy both functions.
   - Bootstrap the first admin (FR-WL-005) in the SQL editor – never commit real addresses:
     `insert into public.allowed_emails (email, role) values ('you@example.org', 'admin');`
   - Set the real complex location: `update public.settings set geofence_lat = …, geofence_lng = …;`
2. **OAuth apps** – Google Cloud, Meta for Developers and Microsoft Entra app registrations with the
   Supabase callback URL; Meta and Microsoft need the in-app privacy policy and data-deletion URLs.
3. **Brevo** – verify the sender address/domain and create an API key (`BREVO_API_KEY`).
4. **Web Push** – `npx web-push generate-vapid-keys`; public key → `VITE_VAPID_PUBLIC_KEY`
   (Cloudflare), private key → Supabase secret `VAPID_PRIVATE_KEY`.
5. **Cloudflare Pages** – connect the GitHub repo, build command `npm run build`, output `dist`, set
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY` per environment.
6. **Backups** – create a private R2 bucket + API token, an `age` key pair (keep the private key
   offline), and the `prod-backup` GitHub environment secrets listed in `.github/workflows/backup.yml`.
7. **GitHub** – environments `dev`, `prod` (required reviewers) with `SUPABASE_DB_URL`; enable secret
   scanning + push protection and branch protection on `main` (CI required).
8. **Monitoring** – UptimeRobot HTTP monitor on the app (also keeps the free Supabase project awake).

## License

[MIT](LICENSE)
