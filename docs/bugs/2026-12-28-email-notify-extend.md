# Bug list 2026-12-28 – e-mail style, instant notifications, extend dialog

Reported by the owner; branch `mzi/bugfix-email-notify-extend`. Source of truth for this batch.

## 1. E-mails do not look like the app (closes #53)

- Requirement: FR-NOTIF-001, 10-ui-ux-guidelines (Branding, Design system; OQ-011), NFR-A11Y-001
- Owner decisions: header icon is the hosted PNG `<app URL>/icons/icon-192.png`; light design only
  (no `prefers-color-scheme: dark` styles).
- Steps: trigger any notification e-mail (booking confirmed/changed, check-in prompt, reminder,
  waitlist offer, cancelled by admin, access removed) or the auth confirmation code; open it.
- Expected: layout matching the app tokens (`src/index.css`): light teal-tinted background, white
  rounded card (radius 14 px, soft border/shadow), header with the teal app icon and the localised
  app name, heading in the app foreground colour, link as a teal (`#0f766e`) button with white text
  (≥ 44 px high), hint as muted text, the 6-digit code large and spaced, small muted footer.
  Table-based HTML with inline styles (Gmail/Outlook safe).
- Actual: unstyled HTML (system font, 20 px heading, paragraph, default blue link); no app name,
  icon or brand colour.
- Area: `supabase/functions/_shared/email.ts`, `_shared/dispatch.ts` (`emailBody`),
  `auth-send-email`, notification locales (all 5), Deno tests.
- Status: fixed

## 2. Notifications wait for the next cron minute (closes #52)

- Requirement: FR-NOTIF-008, FR-BOOK-008, FR-NOTIF-001, FR-BOOK-005, FR-BOOK-010; amends ADR-0013
- Owner decisions: accepted (free tier not endangered); applies to every notification due now;
  the "booking changed" e-mail waits 60 s after the last change so back-to-back changes give one
  e-mail with the final state.
- Steps: A has a booking; B is on the waitlist for it; A cancels.
- Expected: B gets the offer (push, or e-mail without push) within seconds. Every row due now
  (waitlist offer, booking confirmation, cancelled by admin, access removed) is dispatched right
  after commit. `booking_updated` is sent 60 s after the last change (a newer change replaces the
  pending one and restarts the wait); the minute cron stays as fallback (actual 60–120 s).
- Actual: everything waits for the minute pg_cron `dispatch-notifications` job (0–60 s, ~30 s avg).
- Area: new migration – `AFTER INSERT` statement trigger on `notification_outbox` calling
  `dispatch_due_notifications()` when a due row exists; `claim_due_notifications` already
  uses `for update skip locked`; `enqueue_reservation_update` with `send_after = now() + 60 s`;
  pgTAP test; ADR-0017 superseding ADR-0015 (accepted ADRs are immutable) and hosting doc.
- Status: fixed

## 3. Extend dialog lists options when no extension is possible (closes #51)

- Requirement: FR-BOOK-010, BR-023, BR-002
- Owner decisions: the same view applies whenever every option is blocked (max duration, closing
  time, next slot booked); the Extend button stays on the reservation card.
- Steps: running reservation that already lasts the resource's max duration (e.g. 1 h bike) →
  "Extend".
- Expected: no options; a message "It can't be extended any further." plus the reason(s); only
  the back/cancel button.
- Actual: four disabled options, the max-duration note and a disabled "Extend" button.
- Area: `ExtendDialog` in `src/features/reservations/components/ReservationActions.tsx`, new key
  `reservations:extend.notPossible` in all 5 locales, Vitest test.
- Status: fixed
