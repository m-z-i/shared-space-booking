# FR-BOOK – Booking

### FR-BOOK-001 – View availability

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Tenants see availability per resource for a selected day (default: today) within the advance
window. Free, partially booked (shared) and fully booked slots are visually distinct and also
distinguishable without colour (icon/text, NFR-A11Y-001).

**Acceptance criteria**

- Availability updates in near real time (≤ 5 s) when someone else books (Supabase Realtime or refetch on focus).
- Past slots and slots outside opening hours or inside maintenance windows are not selectable.
- For shared resources the remaining capacity is shown (e.g. "3 / 5 free").

### FR-BOOK-002 – Create reservation

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

A tenant selects resource, start slot and duration and confirms. The reservation is created
atomically by the database function `create_reservation()` which validates all business rules.

**Acceptance criteria**

- Given a free slot, when the tenant confirms, then the reservation is stored with status `booked`
  and a confirmation is shown and sent (FR-NOTIF-001).
- Given two tenants confirming the same exclusive slot concurrently, then exactly one succeeds and
  the other receives a localized "Slot just taken" error (DB exclusion constraint, ADR-0006).
- Given a shared resource at capacity, then further bookings for overlapping times are rejected.
- Given a booking violating BR-001…BR-009, then it is rejected with a message naming the rule.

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

Tenants can cancel their own reservation any time before its start (BR-008). The slot becomes
available immediately.

### FR-BOOK-005 – Modify reservation

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Should   | v1      |

Tenants can change the duration or move a reservation to another free slot (implemented as an
atomic cancel + create).

### FR-BOOK-006 – Add to calendar

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Should   | MVP     |

Each reservation offers an `.ics` download / "Add to calendar" link; the confirmation e-mail
contains the same `.ics` attachment.

### FR-BOOK-007 – Quick rebook

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Could    | v1      |

The home screen offers "Book again" shortcuts for the tenant's most frequent resource/time.

### FR-BOOK-008 – Waitlist

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Could    | Later   |

Tenants can join a waitlist for a full slot and get a push notification when it frees up.
