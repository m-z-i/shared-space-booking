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
        Auth["Auth<br/>Google / Facebook / Microsoft / e-mail OTP"]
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
    DB -->|pg_cron + pg_net when outbox has work| EF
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

Per-reservation estimates: ~2 e-mails, ~150 KB Supabase egress (incl. browsing), ~4 Edge Function
invocations, ~3 KB DB storage (incl. audit/outbox).

| Resource                                             | Limit      |  Max reservations/day |
| ---------------------------------------------------- | ---------- | --------------------: |
| Brevo e-mail (2/reservation)                         | 300/day    | **~150** (bottleneck) |
| Brevo e-mail, push-first reminders (1/reservation)   | 300/day    |                  ~300 |
| Supabase egress                                      | 5 GB/month |            ~700–1,000 |
| Edge Function invocations                            | 500k/month |                ~3,000 |
| DB size with 12-month retention                      | 500 MB     |                  ~400 |
| Physical capacity of the 9 units (100 % utilisation) | –          |              ~180–270 |

**Conclusion:** expected load (25–30/day) uses ~10–20 % of the tightest limit. With push-first
reminders the free tier exceeds the physical capacity of the amenities.

## Environments

| Env     | Frontend                             | Backend                   | Data      |
| ------- | ------------------------------------ | ------------------------- | --------- |
| local   | `npm run dev` (Vite)                 | `supabase start` (Docker) | seed data |
| preview | Cloudflare Pages preview per PR      | Supabase **dev** project  | test data |
| prod    | Cloudflare Pages production (`main`) | Supabase **prod** project | real data |

Migrations are applied to dev automatically on merge and to prod via a manual GitHub Actions
workflow (`supabase db push`), never from an agent session.
