# ADR-0017 – Instant notification dispatch, debounced calendar update e-mail

- **Status:** Accepted
- **Date:** 2026-12-28
- **Supersedes:** ADR-0015

## Context

ADR-0013 (restated by ADR-0015) drains `notification_outbox` with a pg_cron job once a minute, so
every notification reaches the user 0–60 s (about 30 s on average) after the event. Owner feedback
(2026-12-28, issue #52): when a reservation is cancelled, the next user on the waitlist must get
the offer within seconds (FR-NOTIF-008, FR-BOOK-008). Residents also tend to change a reservation
several times in a row, and every change sent a calendar update e-mail (FR-BOOK-005, FR-BOOK-010).

## Decision

Everything in ADR-0015 (and, through it, ADR-0013) still applies, except:

- **Instant dispatch:** a statement-level `AFTER INSERT` trigger on `notification_outbox` calls
  `dispatch_due_notifications()` when the statement added a `pending` row that is due now. This
  covers every immediate notification (booking confirmation, waitlist offer, cancelled by admin,
  reservations transferred, access removed). `pg_net` sends the request after the transaction
  commits. The trigger fires at most once per transaction, and an error in it never fails the
  business transaction.
- The **minute pg_cron job stays** for rows that fall due later (reminders, check-in prompts,
  deferred e-mails) and for retries.
- **Debounced calendar update:** the `booking_updated` e-mail is due 60 s after the last change
  (owner decision). A newer change replaces the unsent e-mail and restarts the wait, so back-to-back
  changes give one e-mail with the final state. It is then sent by the minute job (60–120 s).
- Concurrent dispatcher runs are safe: outbox rows are claimed with `for update skip locked`.

## Alternatives considered

- Run the cron job more often – pg_cron's finest schedule is per second, but checking every few
  seconds still adds a delay and runs all day for a few events.
- Supabase Database Webhooks – the same pg_net call, but configured outside the migrations.
- Realtime from the cancelling client – the client is untrusted and may close before sending.

## Consequences

- Immediate notifications arrive within a few seconds of the commit.
- About one extra Edge Function invocation per transaction that queues an immediate
  notification; at 100 reservations/day this is well below 10k/month of the 500k/month free
  limit, so the cron job's ≤ 43,200/month still dominates (`08-architecture-hosting.md`).
- E-mail use does not grow; the debounce removes e-mails for back-to-back changes.
- The calendar update e-mail arrives 1–2 min after the last change.
