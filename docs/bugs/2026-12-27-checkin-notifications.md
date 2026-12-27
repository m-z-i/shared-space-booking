# Bug list 2026-12-27 – quick-start check-in, reminders, push opt-in

Reported by the owner; branch `mzi/bugfix-checkin-notifications`. Source of truth for this batch.

Owner decisions that span several bugs:

- E-mail fallback for reminder and check-in prompt (bugs 2, 4) changes the push-only decision of
  ADR-0013 → new ADR superseding it; capacity estimate in `08-architecture-hosting.md` uses
  100 reservations/day.
- E-mail reserve: non-critical e-mails stop when fewer than **20** sends are left of the daily budget
  (they fall back to push or are dropped); critical e-mails may use the reserve (FR-NOTIF-007).
- Mail-provider failover (second free provider when the budget is used up) is a **separate
  follow-up**, not part of this batch.

## 1. "Start now" reservation is not checked in automatically

- Requirement: FR-BOOK-009, BR-010, FR-NOTIF-003, FR-CHK-002
- Owner decision: requirement change – a quick start is stored as `checked_in` (checked-in time =
  now), set inside `quick_start()`; no check-in prompt is queued for it. Booking confirmation
  (FR-NOTIF-001) unchanged. Check-in stays optional for other reservations.
- Steps: tenant opens a free resource without lead time (e.g. treadmill) → "Start now" → duration → confirm.
- Expected: reservation status `checked_in`; no "tap to check in" prompt.
- Actual: status `booked`; check-in prompt pushed immediately.
- Area: `public.quick_start()` (`20261222000200_quick_start_extend.sql`), check-in prompt enqueue
  (`enqueue_reservation_notifications`, notification-preference trigger), pgTAP, requirement docs.
- Status: fixed

## 2. Reminder default 60 min and e-mail fallback without a push device

- Requirement: FR-NOTIF-002, FR-NOTIF-007, notification matrix, ADR-0013
- Owner decision: keep the 15/30/60 setting, default 60. Push when the user has a device; e-mail
  (user's locale, non-critical, subject to the reserve) only when push is on in preferences but no
  push device is registered. Push off in preferences → no reminder.
- Steps: tenant with default settings books > 1 h ahead; a second tenant without any push device does the same.
- Expected: reminder 60 min before start; the tenant without a device gets it by e-mail.
- Actual: reminder 30 min before start; tenant without a device gets nothing (push row dropped).
- Area: `profiles.reminder_minutes` default; `chooseDelivery()` in `supabase/functions/_shared/dispatch.ts`;
  reminder e-mail template (5 locales); client fallback in `src/features/notifications/api.ts`, MSW mock;
  docs (FR-NOTIF-002, FR-NOTIF-007, matrix, new ADR, capacity table).
- Status: fixed

## 3. Push not turned on after installing the app

- Requirement: FR-NOTIF-005, FR-NOTIF-006, FR-PWA-005
- Owner decision: prompt on first launch of the installed app; silently resubscribe on re-install.
- Steps: resident installs the PWA, opens and signs in, then checks Profile → Notifications.
- Expected:
  - First launch of the installed app (`display-mode: standalone` / `navigator.standalone`), signed
    in, permission not yet decided on this device → one-time dialog "Turn on" / "Not now". "Turn on"
    requests permission and subscribes the device; "Not now" never shows it again on this device.
    Never on the login page or during a booking.
  - Re-install: permission already `granted` and `notify_push` still on → device subscribed silently.
    A user who turned push off is never re-subscribed.
  - Browser tab (not installed): unchanged (profile switch; install popup on phones).
- Actual: "Push on this device" stays off until the resident enables it manually, also after re-install.
- Area: new prompt component + resubscribe hook in `src/features/notifications/` (reusing `enablePush`),
  i18n in 5 locales, FR-NOTIF-005 text, tests.
- Status: fixed

## 4. Check-in prompt e-mail fallback without a push device

- Requirement: FR-NOTIF-003, BR-010, FR-NOTIF-007, notification matrix
- Owner decision: same rules as bug 2 – push if a device exists, otherwise e-mail (non-critical,
  subject to the reserve); push off in preferences → nothing; quick starts get no prompt (bug 1).
- Steps: tenant with push on in preferences but no registered push device; a reservation starts.
- Expected: check-in prompt by e-mail in the user's locale with a link to the reservation.
- Actual: the `checkin_prompt` push row is dropped; no prompt outside the app.
- Area: `chooseDelivery()` in `dispatch.ts`, check-in e-mail template (5 locales), FR-NOTIF-003, matrix.
- Status: fixed

## 5. No "Install app" button on the profile page on phones

- Requirement: FR-PWA-005
- Owner decision: requirement change – new acceptance criterion for an install button on the profile page.
- Steps: phone browser (not installed) → Profile → account button section.
- Expected: "Install app" button at the top of the section (outline style), shown only when the
  install popup could work (phone, not standalone, browser install prompt available or iPhone
  Safari). Android opens the browser's install dialog; iPhone opens the Share → Add to Home Screen
  → Add steps. Not limited by BR-025; closing it does not count as a popup dismissal.
- Actual: no install option on the profile page; only the popup (from the second visit, BR-025 limits).
- Area: `ProfilePage.tsx`, reuse `installKind()` / `InstallPopup` from `src/features/install/`,
  i18n (5 locales), FR-PWA-005, component tests.
- Status: fixed
