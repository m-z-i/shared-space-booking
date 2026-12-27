# Bug list 2026-12-27 – calendar update, cards, season, axis

Reported by the owner; branch `mzi/bugfix-calendar-season-axis`. Source of truth for this batch.

## 1. Changed reservation does not update the user's calendar

- Requirement: FR-BOOK-005, FR-BOOK-010, FR-BOOK-006, FR-NOTIF-001, FR-NOTIF-006
- Owner decision: requirement change – in `09-notification-matrix.md` "Reservation modified" and
  "Reservation extended" become e-mail ○ (on) + `.ics` (opt-in like the booking confirmation,
  non-critical). Own cancellation (FR-BOOK-004) stays without e-mail.
- Steps: book (confirmation e-mail with `.ics`, added to the calendar), then move/shorten or extend it.
- Expected: if e-mail confirmations are on, an e-mail in the user's language with an updated `.ics`:
  same `UID`, higher `SEQUENCE`, so calendar apps update the existing event. Skipped (not deferred)
  when the daily e-mail budget is used up.
- Actual: only the in-app confirmation; the calendar keeps the old time.
- Area: `modify_reservation()` / `extend_reservation()` enqueue no e-mail; `dispatch-notifications`
  attaches `.ics` only to `booking_confirmation`; `icsEvent()` has no `SEQUENCE`; new template in
  all 5 locales.
- Status: fixed

## 2. Extend offered on reservations that have not started

- Requirement: FR-BOOK-010, BR-023
- Owner decision: requirement change – only a running reservation (started, not ended) can be
  extended; upcoming ones use "Change" (FR-BOOK-005). Enforced in the UI and the database.
- Steps: My reservations / home with an upcoming reservation.
- Expected: Change and Add to calendar, no Extend; Extend appears once it has started.
  `extend_reservation()` rejects a not-yet-started reservation with `SSB21 invalid_state`.
- Actual: Change and Extend are shown; the RPC accepts it.
- Area: `ReservationActions.tsx`; `extend_reservation()` in
  `supabase/migrations/20261222000200_quick_start_extend.sql` (pre-go-live, edited in place); pgTAP.
- Status: fixed

## 3. Reservation card: same layout at every width

- Requirement: FR-BOOK-006, FR-BOOK-005, FR-BOOK-010, FR-CHK-002, FR-CHK-004; NFR-A11Y-002
- Steps: My reservations at 360 px and 1280 px with an upcoming and a running reservation.
- Expected: one layout at every width – left: details from the top-left (amenity icon next to the
  name, time, party size, check-in status); right: actions stacked vertically, equal width, 44 px
  (column may be a bit wider on desktop); bottom-left: calendar icon button (upcoming only). Running
  cards: icon next to the name, no calendar button. Focus order follows the visual order (actions,
  then calendar). Home "Running now" banner unchanged.
- Actual: calendar button top-left; running cards keep the amenity icon in its own corner column;
  from 640 px the actions go in a row below the details.
- Area: `ReservationCard` in `ReservationsPage.tsx`, `ReservationActions.tsx`; my-reservations
  mockup; UI guidelines row.
- Status: fixed

## 4. Own booking on the day bar and in the legend has a light rim

- Requirement: FR-BOOK-001 (UI guidelines, availability colours)
- Owner decision: guideline change – "solid teal rectangle with a light rim" becomes "solid teal
  rectangle".
- Steps: book a period, look at the day bar and the "Your booking" legend entry, light and dark.
- Expected: plain solid teal, no border, like the other states; legend swatch same size and corners
  as the others.
- Actual: inset 2 px light ring from `bg-avail-own`.
- Area: `bg-avail-own` in `src/index.css` (DayBar and AvailabilityLegend); guidelines (the mockups
  have no own-booking style).
- Status: fixed

## 5. Out-of-season details do not show the season

- Requirement: BR-020, FR-BOOK-001
- Steps: pick a day outside the pool's season and open the pool's booking panel, all 5 languages.
- Expected: "Out of season. Season: 1 May – 30 September." – localized day and month, no year;
  seasons over the turn of the year read correctly. The home card keeps the short "Out of season".
- Actual: only "Out of season".
- Area: `BookingPanel.tsx` (`unavailable` text), status text, day-month formatter in
  `@/lib/datetime`, new `booking` key in all 5 locales.
- Status: fixed

## 6. "Out of season" status text not dimmed on the home screen

- Requirement: FR-BOOK-001, BR-020, NFR-A11Y-001
- Steps: home screen, a day outside the pool's season, light and dark.
- Expected: the status line is dimmed like the rest of the card with `text-muted-foreground`
  (still ≥ 4.5:1). Other cards unchanged. Supersedes the full-contrast note of bug 8 in
  `2026-12-27-ui-polish.md`.
- Actual: status text at full contrast.
- Area: `src/features/booking/components/ResourceDayCard.tsx`.
- Status: fixed

## 7. Day bar hour axis

- Requirement: FR-BOOK-001
- Steps: home screen day bars at 360 px and 1280 px.
- Expected: no labels at the axis start (6) and end (24 / 23:59); bare 24-hour numbers at every even
  full hour strictly inside the axis (`8 10 12 14 16 18 20 22` for 6–24), each centred at its
  position, all shown on phones too; same in every locale.
- Actual: `06:00 10:00 14:00 18:00 22:00 23:59`, every 4 h plus the end, every other hidden on phones.
- Area: `axisTicks()` in `src/features/booking/model.ts`, `HourAxis` in `DayBar.tsx`; tests.
- Status: fixed
