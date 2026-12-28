# ADR-0015 – Reminder and check-in e-mail fallback with a critical reserve

- **Status:** Superseded by ADR-0017
- **Date:** 2026-12-27
- **Supersedes:** ADR-0013

## Context

ADR-0013 made reminders push-only to save the e-mail budget (Brevo 300/day, app budget 280).
Owner feedback (2026-12-27): residents without a push device miss their reminders and check-in
prompts. The realistic load is at most 100 reservations a day (`08-architecture-hosting.md`), and
push is turned on when the app is installed (FR-NOTIF-005), so most residents get push. Critical
e-mails (admin cancellation, access removal) must not be delayed by reminders using up the budget.

## Decision

Everything in ADR-0013 still applies, except:

- **Reminders and check-in prompts stay push-first.** When the user has push turned on in their
  preferences but no registered push device, the dispatcher sends them by **e-mail** instead, like
  the waitlist offer (FR-NOTIF-002, FR-NOTIF-003, FR-NOTIF-008). With push turned off, nothing is
  sent. These e-mails are non-critical.
- **Critical reserve:** non-critical e-mails are sent only while more than **20** sends of the daily
  budget are left; the rest of the budget is kept for critical e-mails (FR-NOTIF-007). Past the
  reserve, non-critical e-mails fall back to push or are dropped.
- The default reminder lead time is 60 minutes (FR-NOTIF-002).

## Alternatives considered

- Keep push-only reminders (ADR-0013) – rejected by the owner; residents without push get nothing.
- No reserve – rejected; a busy day could delay an admin cancellation e-mail to the next day.
- A second free mail provider when the budget is used up – a separate follow-up, not decided here.

## Consequences

- Up to 3 e-mails per reservation for users without a push device (confirmation, reminder,
  check-in prompt); at 100 reservations/day this stays within the budget unless almost nobody has push.
- On a day that reaches the reserve, non-critical e-mails are dropped for users without push.
- The reserve is a code constant (`EMAIL_CRITICAL_RESERVE` in `supabase/functions/_shared/dispatch.ts`).
