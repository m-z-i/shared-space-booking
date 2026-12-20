# FR-BOOK – Booking

### FR-BOOK-001 – View availability

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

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
- A period in a maintenance window is visibly marked as under maintenance; show its reason when provided.
- Cleaning windows (BR-016) are shown as information ("Cleaning") on the timeline.
- For a booked period, show who owns the reservation according to the owner's profile visibility
  (FR-PROF-005): apartment code always; full name, phone and e-mail only for public profiles.
  Admins always see all details. Also show whether the owner has checked in.
- For limited shared resources the free places are shown (e.g. "3 / 5 free"); for the pool
  (unlimited) the number of people already booked is shown.

### FR-BOOK-002 – Create reservation

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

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

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Tenants see upcoming and past (last 30 days) own reservations with status. Upcoming reservations
are cached for offline viewing (FR-PWA-002).

### FR-BOOK-004 – Cancel reservation

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Tenants can cancel their own reservation before or during its reserved period (BR-008). They may
also end an active reservation early, whether or not they checked in. The unused time becomes
available immediately.

**Acceptance criteria**

- Given the tenant's own active reservation, when they cancel or end it, then the reservation
  releases its unused time immediately and no other user's reservation can be cancelled by them.

### FR-BOOK-005 – Modify reservation

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Should   | v1      |

Tenants can change the duration or move a reservation to another free period (implemented as an
atomic cancel + create).

### FR-BOOK-006 – Export to calendar (Google & Apple)

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Each reservation can be exported to the user's calendar: an "Add to Google Calendar" link
(pre-filled event) and an `.ics` download for Apple Calendar (and other iCalendar apps). The
confirmation e-mail contains the same `.ics` attachment. Calendar reminders replace e-mail
reminders (FR-NOTIF-002).

**Acceptance criteria**

- Given an upcoming reservation, when the user taps "Add to Google Calendar", then Google Calendar
  opens with title (resource name in the user's language), start, end and timezone Europe/Budapest pre-filled.
- Given an upcoming reservation, when the user taps "Add to Apple Calendar", then a valid
  iCalendar (RFC 5545) file with a stable `UID` per reservation is downloaded/opened.
- Exported events contain no other residents' personal data.

### FR-BOOK-007 – Quick rebook

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Could    | v1      |

The home screen offers "Book again" shortcuts for the tenant's most frequent resource/time.

### FR-BOOK-008 – Waitlist

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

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
