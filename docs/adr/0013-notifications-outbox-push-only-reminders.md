# ADR-0013 – Notifications via outbox, push-only reminders

- **Status:** Superseded by ADR-0015
- **Date:** 2026-12-18
- **Supersedes:** ADR-0009

## Context

E-mail is the scarcest free resource (Brevo 300/day). Reminders and prompts are time-based.
Edge Function invocations are limited (500k/month).

Owner feedback (2026-12-18): e-mail reminders before a reservation are not needed – exporting the
reservation to Google/Apple Calendar (FR-BOOK-006) gives users calendar alarms. Push reminders stay
(FR-NOTIF-002, NFR-COST-002). ADR-0009 allowed opt-in e-mail reminders; everything else in it
still applies and is restated below.

## Decision

- Business functions insert rows into `notification_outbox` (channel, template, payload,
  `send_after`, `dedupe_key`). Scheduled notifications (reminders, check-in prompts) are inserted at
  booking time with a future `send_after` and cancelled with the reservation.
- A pg_cron job (every minute) checks for due rows **in SQL** and only then calls the
  `dispatch-notifications` Edge Function via `pg_net` – no invocation when there is nothing to send.
- **Reminders are push-only.** No e-mail reminder is offered or sent; the e-mail reminder
  preference is removed (FR-NOTIF-006). Calendar export (FR-BOOK-006) replaces e-mail reminders.
- E-mail remains for booking confirmations (with `.ics`) and critical notices (FR-NOTIF-001,
  FR-NOTIF-004).
- The dispatcher enforces the daily e-mail budget (`settings.email_daily_budget`, default 280):
  non-critical e-mails fall back to push, critical e-mails are deferred (FR-NOTIF-007).
- Web Push uses VAPID keys (private key in Edge Function secrets). Expired subscriptions (404/410) are deleted.

## Alternatives considered

- Keep opt-in e-mail reminders (ADR-0009) – rejected by the owner; calendar export covers the need
  and saves e-mail budget.
- Drop all reminders, including push – rejected by the owner; push reminders stay.

## Consequences

- Reliable, retryable, auditable notifications; idempotent via `dedupe_key`.
- Slight delay (≤ 1 min) for notifications.
- Fewer e-mails per booking, more headroom in the daily budget.
- Users without push get no reminder unless they export the reservation to a calendar.
- Implementation follow-up: remove any e-mail reminder scheduling and preference in a new migration
  (append-only) and in the dispatcher/UI.
