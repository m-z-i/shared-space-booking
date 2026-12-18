# ADR-0009 – Notifications via outbox, push-first

- **Status:** Superseded by ADR-0013
- **Date:** 2026-11-30

## Context

E-mail is the scarcest free resource (Brevo 300/day). Reminders and prompts are time-based.
Edge Function invocations are limited (500k/month).

## Decision

- Business functions insert rows into `notification_outbox` (channel, template, payload,
  `send_after`, `dedupe_key`). Scheduled notifications (reminders, check-in prompts) are inserted at
  booking time with a future `send_after` and cancelled with the reservation.
- A pg_cron job (every minute) checks for due rows **in SQL** and only then calls the
  `dispatch-notifications` Edge Function via `pg_net` – no invocation when there is nothing to send.
- Push is the default reminder channel; e-mail reminders are opt-in.
- The dispatcher enforces the daily e-mail budget (`settings.email_daily_budget`, default 280):
  non-critical e-mails fall back to push, critical e-mails are deferred.
- Web Push uses VAPID keys (private key in Edge Function secrets). Expired subscriptions (404/410) are deleted.

## Consequences

- Reliable, retryable, auditable notifications; idempotent via `dedupe_key`.
- Slight delay (≤ 1 min) for notifications.
