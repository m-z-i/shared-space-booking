---
description: 'Supabase Edge Function (Deno) conventions: input validation, secrets, CORS, service role usage, web push and e-mail sending. Use when editing supabase/functions.'
applyTo: 'supabase/functions/**'
---

# Edge Functions (Deno)

- One folder per function: `supabase/functions/<name>/index.ts`; shared code in `supabase/functions/_shared/`.
- Use `Deno.serve`. Import npm packages with `npm:` specifiers pinned to a version (e.g. `npm:zod@4`).
- Validate every input with zod; reject unknown fields. Return JSON `{ error: code }` with proper HTTP status.
- Authentication:
  - Functions called by pg_cron/pg_net verify a shared secret header (`x-cron-secret`) compared in constant time.
  - Functions called by users verify the JWT (default `verify_jwt = true` in `supabase/config.toml`).
  - Auth hooks verify the Standard Webhooks signature (`SEND_EMAIL_HOOK_SECRET`).
- Secrets only via `Deno.env.get()`; documented in `supabase/functions/.env.example`. Never log secrets, tokens, e-mails or coordinates.
- `SUPABASE_SERVICE_ROLE_KEY` bypasses RLS – use it only server-side and keep queries minimal and explicit.
- CORS: allow only the app origins from `ALLOWED_ORIGINS`.
- Web Push: VAPID keys from env; delete subscriptions on 404/410.
- E-mail: respect `settings.email_daily_budget` (see ADR-0009); render the template in the recipient's locale.
- Keep functions small and idempotent (outbox rows are claimed with `for update skip locked`).
