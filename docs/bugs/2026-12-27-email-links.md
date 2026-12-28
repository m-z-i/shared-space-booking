# Bug list 2026-12-27 – e-mail links

Reported by the owner; branch `mzi/bugfix-email-links`. Source of truth for this batch.

## 1. E-mails show a raw URL instead of a labelled link

- Requirement: FR-NOTIF-001 (also the e-mail fallbacks of FR-NOTIF-002, FR-NOTIF-003, FR-NOTIF-008)
- Steps: book a resource with e-mail confirmations on → open the confirmation e-mail.
- Expected: a short hint saying what the link is for, then a link with readable text, in the
  recipient's language (all 5 locales). Owner-approved wording (en):

  | E-mail                                | Hint                                                | Link text                 |
  | ------------------------------------- | --------------------------------------------------- | ------------------------- |
  | booking_confirmation, booking_updated | To modify or cancel the reservation, use this link. | Go to reservation details |
  | reminder                              | To modify or cancel the reservation, use this link. | Go to reservation details |
  | checkin_prompt                        | To check in, use this link.                         | Go to reservation details |
  | cancelled_by_admin                    | –                                                   | View my reservations      |
  | reservations_transferred              | –                                                   | View my reservations      |
  | waitlist_offer                        | To accept or decline the offer, use this link.      | Go to the offer           |
  | access_removed                        | –                                                   | Open the app              |

- Actual: the body ends with `<br><br><a href="URL">URL</a>` – the raw URL as link text and no
  explanation.
- Area: `supabase/functions/dispatch-notifications/index.ts`, `supabase/functions/_shared/messages.ts`,
  `supabase/functions/_shared/i18n/<lng>/notifications.json`, Vitest for `_shared`.
- Status: fixed

## 2. Admin Reservations and Residents scroll sideways on phones; bottom menu not fixed

- Requirement: NFR-RESP-001 (pages of FR-ADM-002, FR-WL-001)
- Owner decision: added to this batch after collection ended (same PR).
- Steps: admin on a phone (reproduced at 360 px, hu and en) → Admin → Reservations or Residents.
- Expected: the page stays at screen width; only the table scrolls inside its box; the bottom menu stays fixed.
- Actual: the document is 630–717 px (Reservations) / 398–431 px (Residents) wide; the page scrolls
  sideways and the fixed bottom menu stretches to that width.
- Cause: the `overflow-x-auto` table box is not positioned, so the absolutely positioned `sr-only`
  texts in the table (hidden "Actions" header, caption) are placed relative to the page at their
  place in the wide table and widen the document. `position: relative` on the box fixes it (measured).
- Area: table wrappers in `ReservationsAdminPage.tsx`, `ResidentsPage.tsx`, `OverviewPage.tsx`,
  `AuditLog.tsx` → shared `TableScroll` in `src/components/ui/`.
- Status: fixed

## 3. Home screen shows "Book again" above the day picker

- Requirement: FR-BOOK-007; home layout in `10-ui-ux-guidelines.md`
- Owner decision: requirement change – "Book again" goes between the day picker and the resource
  list (guideline row updated); added to this batch.
- Steps: tenant with past reservations opens Home.
- Expected: running/next booking → day picker → "Book again" → resources.
- Actual: running/next booking → "Book again" → day picker → resources.
- Area: `src/features/booking/components/HomePage.tsx`, `Reservations.test.tsx`, UI/UX guideline.
- Status: fixed

## 4. Loading shows only a spinner, no visible text

- Requirement: NFR-A11Y-001
- Owner decision: added to this batch; in the one-line status row of the Change dialog the text goes
  next to the ring instead of below it.
- Steps: open any page or action that loads data (page loads, route changes, booking panel, reservation actions).
- Expected: "Loading…" (`common:states.loading`, all 5 locales) is visible below the ring.
- Actual: only the ring is visible; the text is screen-reader only.
- Area: `src/components/ui/spinner.tsx`, `ModifyDialog.tsx`, `spinner.test.tsx`.
- Status: fixed
