# Bug list 2026-12-28 – Maintenance mode

Reported by the owner; branch `mzi/bugfix-maintenance-mode`. Source of truth for this batch.

## 1. Site-wide maintenance mode switched by a Cloudflare Pages variable

- Requirement: NFR-AVAIL-002 (new, owner-approved in this batch)
- Steps: set `VITE_MAINTENANCE_MODE=true` in the Cloudflare Pages project, retry the deployment and
  open the site on any route, as any role, at any viewport, in any locale and theme.
- Expected: every route except the legal pages (privacy, data deletion, imprint; FR-AUTH-006) shows a
  maintenance page saying the site is not operational right now, in all 5 locales. When the optional
  `VITE_MAINTENANCE_UNTIL` (ISO 8601 time) is set and valid, the page also shows the expected end in
  the complex timezone. `false` or unset means normal operation. The flag is build-time (owner
  decision): switching it needs a redeploy. Admins see the page too. The Supabase backend keeps
  running; only the web UI is blocked.
- Actual: no maintenance mode exists.
- Area: `src/features/maintenance/` (flag parsing, page), root-route gate and `/maintenance` route in
  `src/app/router.tsx`, `siteMaintenance.*` keys in `common.json`, `.env.example`, `src/vite-env.d.ts`,
  `docs/requirements/05-non-functional.md`, `docs/requirements/08-architecture-hosting.md`.
- Note: `/terms` stays reachable as a legal page as well; an expected end in the past is not shown.
- Status: fixed
