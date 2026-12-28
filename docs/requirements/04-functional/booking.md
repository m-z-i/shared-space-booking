# FR-BOOK – Booking

### FR-BOOK-001 – View availability

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Tenants see availability per resource for a selected day (default: today) within the advance
window as a timeline – there are no predefined time blocks (BR-015). Free, partially booked
(shared) and fully booked periods are visually distinct and also distinguishable without colour
(icon/text, NFR-A11Y-001).

**Acceptance criteria**

- The day picker scrolls horizontally from today to the last day of the resource's advance window (BR-005);
  given an admin changes the window, then the picker covers the new range. On the home screen it covers
  the longest window, and a resource not yet bookable on the selected day says so.
- Availability updates in near real time (≤ 5 s) when someone else books (Supabase Realtime or refetch on focus).
- Past times and times outside opening hours or season (BR-020), within the lead time (BR-019), inside maintenance windows or inside cleaning windows are not selectable.
- Given a day outside an amenity's season (BR-020), then its details say so and name the season by
  day and month without a year (e.g. "Season: 1 May – 30 September"); the home screen card only says
  "Out of season".
- A period in a maintenance window is visibly marked as under maintenance; show its reason when provided.
- Cleaning windows (BR-016) are shown as information ("Cleaning") on the timeline.
- On the day bar every unavailable state (partly booked, booked, cleaning, maintenance) has the same
  soft diagonal stripes, each in its own colour; free and closed are plain, and the resident's own
  bookings have their own look. A legend names every state.
- On today's date the time pickers offer no start before the current time, although the database
  still accepts the BR-003 grace (used by quick start, BR-022).
- For a booked period, show who owns the reservation according to the owner's profile visibility
  (FR-PROF-005): apartment code always; full name, phone and e-mail only for public profiles.
  Admins always see all details. Also show whether the owner has checked in.
- For limited shared resources the free places are shown (e.g. "3 / 5 free"); for the pool
  (unlimited) the number of people already booked is shown.

### FR-BOOK-002 – Create reservation

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

A tenant selects resource, start and end time (5-minute steps, BR-015), for shared bookings the
number of guests (BR-017) and, for the sauna, exclusive or shared use, then confirms. The
reservation is created atomically by the database function `create_reservation()` which validates
all business rules.

**Acceptance criteria**

- Given a free period, when the tenant confirms, then the reservation is stored with status `booked`
  and a confirmation is shown and sent (FR-NOTIF-001).
- Given two tenants confirming the same exclusive period concurrently, then exactly one succeeds and
  the other receives a localized "Time just taken" error (DB exclusion constraint, ADR-0006).
- Given a shared resource, when the party size (1 + guests) exceeds the free places at any moment
  of the requested period, then the booking is rejected.
- Given the sauna with 1 + 2 guests booked as shared, then 1 place remains bookable by others and
  an exclusive sauna booking for an overlapping period is rejected.
- Given a 3-minute or off-step time (e.g. 10:03), then the booking is rejected (BR-002, BR-015).
- Given a booking violating BR-002…BR-009, BR-013…BR-017, BR-019 or BR-020, then it is rejected with a message
  naming the rule.
- Given the requested period is not available on a limited-capacity resource, then the tenant is
  offered to join the waitlist (FR-BOOK-008).

### FR-BOOK-003 – My reservations

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Tenants see upcoming and past (last 30 days) own reservations with status. Upcoming reservations
are cached for offline viewing (FR-PWA-002).

### FR-BOOK-004 – Cancel reservation

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Tenants can cancel their own reservation before or during its reserved period (BR-008). They may
also end an active reservation early, whether or not they checked in. The unused time becomes
available immediately.

**Acceptance criteria**

- Given the tenant's own active reservation, when they cancel or end it, then the reservation
  releases its unused time immediately and no other user's reservation can be cancelled by them.

### FR-BOOK-005 – Modify reservation

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

Tenants can change the start and end of their own upcoming reservation on the same resource: move it
to another free period or shorten it. The change is applied atomically by a database function (RPC):
either the new period is stored or the reservation stays unchanged. Extending the end only is
FR-BOOK-010; ending a running reservation early is FR-CHK-004.

**Acceptance criteria**

- Given the tenant's own `booked` reservation that has not started, when they move it to a free
  period of the same resource, then the same reservation (same `UID` in calendar exports, FR-BOOK-006)
  holds the new period and the change is confirmed in-app.
- Given the new period is not free or breaks a rule (BR-002…BR-005, BR-009, BR-013…BR-017, BR-019,
  BR-020), then it is rejected naming the rule and the original period is kept.
- Given two tenants, when one moves a reservation into a period the other is booking at the same
  moment, then exactly one succeeds (ADR-0006).
- The modified reservation counts once for BR-006 and BR-007: its own old period never blocks its
  new period.
- Given a modification frees time that a waitlist entry is waiting for, then the waitlist offer is
  made as for a cancellation (BR-018).
- Given a running, completed or cancelled reservation, or another tenant's reservation, then it
  cannot be modified.
- Given a modified reservation, then reminders follow the new start time.
- Given a modified reservation and e-mail confirmations on (FR-NOTIF-006), then an e-mail with the
  updated `.ics` (same `UID`, higher `SEQUENCE`) is sent so the calendar event moves (FR-NOTIF-001).

### FR-BOOK-006 – Export to calendar (Google & Apple)

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Each reservation can be exported to the user's calendar: an "Add to Google Calendar" link
(pre-filled event) and an `.ics` download for Apple Calendar (and other iCalendar apps). The
confirmation e-mail contains the same `.ics` attachment. Calendar reminders replace e-mail
reminders (FR-NOTIF-002).

**Acceptance criteria**

- Given an upcoming reservation, when the user taps "Add to Google Calendar", then Google Calendar
  opens with title (resource name in the user's language), start, end and the complex timezone pre-filled.
- Given an upcoming reservation, when the user taps "Add to Apple Calendar", then a valid
  iCalendar (RFC 5545) file with a stable `UID` per reservation is downloaded/opened; its `SEQUENCE`
  grows with every modification or extension, so calendars update the existing event.
- Exported events contain no other residents' personal data.

### FR-BOOK-007 – Quick rebook

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Could    | MVP     |

The home screen offers "Book again" shortcuts for the tenant's most frequent resource/time.

**Acceptance criteria**

- Given a tenant with past reservations, then the home screen shows "Book again" shortcuts built
  only from that tenant's own reservations, each naming the resource, time of day and duration.
- Given a tenant taps a shortcut, then the booking form opens pre-filled with that resource, time and
  duration on the selected day; nothing is booked until the tenant confirms (FR-BOOK-002).
- Given the pre-filled period is not available on the selected day, then the form says so and the
  tenant can change it; all booking rules apply as for any reservation.
- Given a tenant without past reservations, or a resource that is no longer active, then no
  shortcut is shown for it.

**Notes / links:** How many shortcuts to show and over which period to count them are UI details
for the mockup; they are not booking rules.

### FR-BOOK-008 – Waitlist

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

If the requested period of a limited-capacity resource (every resource except the pool) is taken,
the tenant can join the waitlist for that resource, period and party size/mode. The waitlist is a
first-in-first-out queue (BR-018). When a reservation is cancelled or ended early and the waiting
entry's period becomes available, the first waiting user receives an offer (FR-NOTIF-008) and can
accept or decline it. Accepting creates the reservation; declining or not answering within the
offer time (default 30 min, admin-editable) passes the offer to the next user, and so on.

```mermaid
stateDiagram-v2
    [*] --> waiting
    waiting --> offered: capacity frees up
    offered --> accepted: user accepts
    offered --> declined: user declines
    offered --> expired: offer time over
    waiting --> cancelled: user leaves / start passed
    accepted --> [*]
    declined --> [*]
    expired --> [*]
    cancelled --> [*]
```

**Acceptance criteria**

- Given the pool (unlimited capacity), then no waitlist option is shown.
- Given only part of a waiting entry's period becomes free, then no offer is made (BR-018).
- Given a tenant already holds the maximum number of active entries (BR-018), when they join another
  waitlist, then it is rejected with a message naming the limit.
- Given users A then B waiting for the same treadmill period, when the reservation is cancelled,
  then only A receives an offer.
- Given A accepts within the offer time, then A's reservation is created via `create_reservation()`
  and B keeps waiting.
- Given A declines or the offer expires, then B receives the offer.
- Given accepting would violate a business rule (e.g. BR-006 limit), then no reservation is created,
  the user sees the rule message and the offer passes to the next user.
- Given the requested start has passed, then remaining waiting entries are closed without offers.
- Tenants can see and leave their own waitlist entries; they never see other users' entries.

### FR-BOOK-009 – Quick start

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

A tenant standing at a free resource wants to use it right away without picking times on the
timeline. They tap "Start now", choose a duration (and, for shared bookings, guests per BR-017),
and confirm. The reservation starts now (BR-022) and ends after the chosen duration. It is created by
`create_reservation()` with all business rules applied, like FR-BOOK-002, and is checked in at once
(BR-010), because the tenant is at the resource.

**Acceptance criteria**

- Given a resource with no active reservation until now + 30 min, when the tenant starts it now for
  30 min, then a `checked_in` reservation from the current 5-minute step (BR-022) to start + 30 min is
  stored and confirmed (FR-NOTIF-001); no reminder or check-in prompt is sent (FR-NOTIF-003).
- Given an exclusive resource free now but reserved by someone else from now + 20 min, when the tenant
  starts it now for 30 min, then it is rejected (BR-021) and no reservation is created.
- Given a shared resource whose free places drop below the party size at any moment before the
  chosen end, then the quick start is rejected (BR-021, BR-014).
- Given a rejected quick start, then the app shows the longest duration that is still free from now
  if it is at least the resource's minimum duration (BR-002), and never shortens the booking
  without the tenant confirming.
- Given the chosen end lies after closing time, in a cleaning or maintenance window, or outside the
  season, then it is rejected naming the rule (BR-004, BR-009, BR-016, BR-020).
- Given a resource with a lead time above 0 (BR-019, e.g. the sauna), then "Start now" is not offered (BR-024).
- The duration picker offers only durations between the resource's min and max (BR-002) in 5-minute
  steps (BR-015).
- Given two tenants starting the same exclusive resource at the same moment, then exactly one
  succeeds (ADR-0006).

**Notes / links:** BR-021, BR-022, BR-024; OQ-019 (round down) and OQ-020 (hidden for the sauna) resolved.

### FR-BOOK-010 – Extend reservation

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

A tenant can move the end of their own running reservation (started, not yet ended) later by a chosen duration,
e.g. when a workout takes longer than planned. Resource, start, party size and mode stay the same.
The extension is applied atomically by a database function (RPC), like every reservation write.

**Acceptance criteria**

- Given the tenant's own `booked` or `checked_in` reservation that has started and not ended, when they extend it
  by 15 min and the added period is free, then its end moves 15 min later and the change is
  confirmed in-app.
- Given the added period overlaps another reservation on an exclusive resource, or the shared
  resource lacks places for the party size at any moment of it, then the extension is rejected
  (BR-023) and the reservation is unchanged.
- Given the new total duration would exceed the resource's max duration (BR-002), then it is
  rejected naming the rule.
- Given the new end lies after closing time, in a cleaning or maintenance window, or outside the
  season, then it is rejected naming the rule (BR-004, BR-009, BR-016, BR-020).
- Given the tenant holds another reservation overlapping the added period, then the extension is
  rejected unless BR-013 allows that overlap.
- An extension does not count as a new reservation for BR-006 and BR-007.
- Given another tenant's reservation, a completed or cancelled reservation, then it cannot be extended.
- Given the tenant's own reservation that has not started, then "Extend" is not offered and an
  extension is rejected; the tenant uses "Change" (FR-BOOK-005) instead.
- Given an extended reservation, then its calendar export (FR-BOOK-006) shows the new end with the
  same `UID` and a higher `SEQUENCE`, and reminders are unaffected.
- Given an extended reservation and e-mail confirmations on (FR-NOTIF-006), then an e-mail with the
  updated `.ics` is sent (FR-NOTIF-001).

**Notes / links:** BR-023; OQ-021 resolved (capped at max duration). Moving or shortening a reservation stays in FR-BOOK-005.

### FR-BOOK-011 – Reservation details on the day bar

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

On desktop, residents can see at a glance when a booked period starts and ends and how many people
it is for, without opening the booking panel.

**Acceptance criteria**

- Given a day bar with reservations, when a resident points with a mouse at a booked period, then a
  tooltip lists each reservation of that period with its start–end time and number of persons.
- The tooltip never shows who booked; owner details stay in the booking panel under the visibility
  rules of FR-BOOK-001 / FR-PROF-005.
- On touch screens and for keyboard and screen-reader users, the same details are in the booking
  panel opened from the resource (the day bar itself is decorative).

**Notes / links:** FR-BOOK-001; owner decision 2026-12-27.
