# 08 – Architecture & Hosting

## Component overview

```mermaid
flowchart LR
    subgraph Device["User device"]
        PWA["React PWA<br/>(Vite, service worker)"]
    end
    subgraph CF["Cloudflare (free)"]
        Pages["Cloudflare Pages<br/>static hosting + _headers"]
        R2[("R2 bucket<br/>encrypted backups")]
    end
    subgraph SB["Supabase (free)"]
        Auth["Auth<br/>Google / Facebook / Microsoft OAuth<br/>optional e-mail + password"]
        DB[("Postgres<br/>RLS, pg_cron, btree_gist")]
        EF["Edge Functions<br/>send-push, send-email"]
        RT["Realtime"]
    end
    Brevo["Brevo SMTP<br/>300 e-mails/day"]
    PushSvc["Browser push services<br/>FCM / APNs / Mozilla"]
    GHA["GitHub Actions<br/>CI + nightly backup"]

    PWA -->|HTTPS| Pages
    PWA -->|supabase-js| Auth
    PWA -->|PostgREST + RPC| DB
    PWA <-->|websocket| RT
    DB -->|pg_net on new due rows, pg_cron fallback| EF
    EF --> Brevo
    EF --> PushSvc
    PushSvc --> PWA
    Auth --> Brevo
    GHA -->|pg_dump + age| R2
```

## Providers

| Concern                   | Provider            | Free-tier limits (checked 2026-11-30)                                                                                                                    | Notes                                                     |
| ------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Static hosting            | Cloudflare Pages    | Unlimited bandwidth & requests, 500 builds/month                                                                                                         | Preview deployment per PR                                 |
| Database, Auth, Functions | Supabase Free       | 500 MB DB, 5 GB egress, 50k MAU, 500k Edge Function invocations, 200 realtime connections, 2 projects; **paused after 7 days of inactivity**; no backups | Auth Hooks on Free: Custom Access Token + Send Email only |
| E-mail                    | Brevo Free          | 300 e-mails/day (verify on signup)                                                                                                                       | Custom SMTP for Supabase Auth + transactional             |
| Push                      | Web Push (VAPID)    | Free                                                                                                                                                     | iOS ≥ 16.4 only when installed to home screen             |
| Backups                   | Cloudflare R2       | 10 GB storage, 1M class-A ops/month                                                                                                                      | `age`-encrypted dumps                                     |
| CI/CD                     | GitHub Actions      | Unlimited minutes for public repos                                                                                                                       | CodeQL, Dependabot free for public repos                  |
| Monitoring                | UptimeRobot, Sentry | 50 monitors / 5k errors per month                                                                                                                        | UptimeRobot ping also prevents Supabase pausing           |

Two Supabase projects are used: **dev** (agents/MCP, preview deployments) and **prod**.

## Free-tier capacity

Per-reservation estimates: ~1 e-mail (confirmation; reminder and check-in prompt only for users
without a push device, ADR-0015, so up to 3), ~150 KB
Supabase egress (incl. browsing), ~4 Edge Function invocations, ~3 KB DB storage (incl. audit/outbox).

| Resource                                              | Limit      |     Max reservations/day |
| ----------------------------------------------------- | ---------- | -----------------------: |
| Brevo e-mail (1–3/reservation, budget 280)            | 300/day    | **~95–280** (bottleneck) |
| Supabase egress                                       | 5 GB/month |               ~700–1,000 |
| Edge Function invocations                             | 500k/month |                   ~3,000 |
| DB size with 12-month retention                       | 500 MB     |                     ~400 |
| Physical capacity of the 10 units (100 % utilisation) | –          |                 ~180–270 |

**Conclusion:** the realistic load is at most 100 reservations/day (owner, 2026-12-27). With most
residents on push this is ~100–160 e-mails/day, within the budget; only if almost nobody has push
do reminders and check-in prompts reach the critical reserve (20 e-mails, FR-NOTIF-007) and get
dropped. A second free mail provider as failover is a separate follow-up.

## Environments

| Env     | Frontend                             | Backend                   | Data      |
| ------- | ------------------------------------ | ------------------------- | --------- |
| local   | `npm run dev` (Vite)                 | `supabase start` (Docker) | seed data |
| preview | Cloudflare Pages preview per PR      | Supabase **dev** project  | test data |
| prod    | Cloudflare Pages production (`main`) | Supabase **prod** project | real data |

### Maintenance mode (NFR-AVAIL-002)

| Step | Action                                                                                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| On   | Cloudflare Pages project → Settings → Variables: `VITE_MAINTENANCE_MODE=true`, optional `VITE_MAINTENANCE_UNTIL=2027-01-05T18:00:00+01:00`; then Deployments → Retry deployment. |
| Off  | Set `VITE_MAINTENANCE_MODE=false` (or remove it) and retry the deployment.                                                                                                       |

The variables are read at build time, so each switch needs a redeploy (~1–2 min); installed PWAs pick it
up through the normal service-worker update. Every route except `/privacy`, `/data-deletion`,
`/imprint` and `/terms` redirects to `/maintenance`. The Supabase backend, cron jobs and push keep
running; pause them separately if the maintenance needs it.

Migrations are applied to dev automatically on merge and to prod via a manual GitHub Actions
workflow (`supabase db push`), never from an agent session.
