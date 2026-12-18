# 06 – Business Rules

> Values below are initial defaults; values still marked **Proposed** need confirmation where noted
> in [14-open-questions.md](14-open-questions.md). Booking limits and per-resource duration rules
> are administrator-editable settings, so changing them does not require a code change.

## Per-resource defaults

There are no predefined time blocks: start and end are chosen freely in 5-minute steps (BR-015).

| Resource                 | Min / Max duration (BR-002) | Opening hours (BR-004) | Cleaning windows (BR-016) | Advance window (BR-005) |
| ------------------------ | --------------------------: | ---------------------- | ------------------------- | ----------------------: |
| Fitness bicycles (L/R)   |                 10 / 60 min | 06:00–22:00 daily      | set by admin              |                  7 days |
| Treadmills (L/R)         |                 10 / 60 min | 06:00–22:00 daily      | set by admin              |                  7 days |
| Elliptical               |                 10 / 60 min | 06:00–22:00 daily      | set by admin              |                  7 days |
| Gym space (5 places)     |                 10 / 90 min | 06:00–22:00 daily      | set by admin              |                  7 days |
| Relax room               |                10 / 180 min | 08:00–22:00 daily      | set by admin              |                 14 days |
| Sauna (4 places)         |                10 / 120 min | 14:00–22:00 daily      | set by admin              |                  7 days |
| BBQ space                |                10 / 240 min | 10:00–22:00 daily      | set by admin              |                 30 days |
| Pool (unlimited, shared) |                  10 / ? min | ? (OQ-016)             | set by admin              |              ? (OQ-016) |

The **minimum duration is 10 minutes for every resource** by default (owner decision). Admins can
adjust per-resource duration limits, opening hours, cleaning windows and advance windows, and the
global/per-resource booking limits below, without a code change. The listed values remain initial
defaults, not hard-coded ceilings.

BBQ space and relax room have `allow_parallel_booking` set, so the same person may book both for
overlapping times (BR-013).

## Rules

| ID     | Rule                                                                                                                                                                                                                                                                                                                                                                                       | Default                              | Status     |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ | ---------- |
| BR-001 | Reservations start and end on slot boundaries of the resource (deprecated: replaced by flexible times, BR-015).                                                                                                                                                                                                                                                                            | –                                    | Deprecated |
| BR-002 | Duration is between the resource's administrator-configurable min and max duration.                                                                                                                                                                                                                                                                                                        | min 10 min                           | Approved   |
| BR-003 | Reservations cannot start in the past. A start up to 10 min before now is accepted (spontaneous use).                                                                                                                                                                                                                                                                                      | 10 min grace                         | Proposed   |
| BR-004 | Reservations lie fully within the resource's administrator-managed opening hours for that weekday (complex timezone).                                                                                                                                                                                                                                                                      | see table                            | Proposed   |
| BR-005 | Start lies within the resource's administrator-editable advance window.                                                                                                                                                                                                                                                                                                                    | see table                            | Proposed   |
| BR-006 | A person may hold at most N future (booked/checked-in) reservations in total; an admin can change N without a code change.                                                                                                                                                                                                                                                                 | N = 3 (editable)                     | Approved   |
| BR-007 | A person may hold at most M reservations per resource per calendar day; an admin can change M without a code change.                                                                                                                                                                                                                                                                       | M = 1 (editable)                     | Approved   |
| BR-008 | A user may cancel or end their own reservation during its reserved period; the unused time becomes bookable immediately.                                                                                                                                                                                                                                                                   | –                                    | Approved   |
| BR-009 | No booking overlaps a maintenance window. Residents can see the resource marked as under maintenance and its reason when provided.                                                                                                                                                                                                                                                         | –                                    | Approved   |
| BR-010 | Check-in is optional and available during the reservation; the user is prompted to check in when it starts.                                                                                                                                                                                                                                                                                | –                                    | Approved   |
| BR-011 | No-show penalty (deprecated; no penalty or booking block for missing check-in).                                                                                                                                                                                                                                                                                                            | –                                    | Deprecated |
| BR-012 | When a user is removed from the whitelist, their future reservations are cancelled.                                                                                                                                                                                                                                                                                                        | –                                    | Proposed   |
| BR-013 | A person cannot hold overlapping reservations on two different resources at the same time (except BBQ + relax room).                                                                                                                                                                                                                                                                       | –                                    | Proposed   |
| BR-014 | `exclusive`: 1 reservation at a time. `shared`: the sum of party sizes (BR-017) of overlapping reservations never exceeds `capacity` (unlimited = no check). `exclusive_or_shared`: an exclusive booking needs no overlapping reservation and blocks all places; a shared booking needs no overlapping exclusive booking and enough free places.                                           | gym = 5, sauna = 4, pool = unlimited | Approved   |
| BR-015 | Start and end times are flexible (no predefined time blocks) and lie on 5-minute steps in the complex timezone.                                                                                                                                                                                                                                                                            | 5 min step                           | Approved   |
| BR-016 | No booking overlaps a cleaning window of the resource. Cleaning windows are recurring per weekday, managed by admins and shown as information in the booking view.                                                                                                                                                                                                                         | –                                    | Approved   |
| BR-017 | A shared booking (mode `shared`, or `exclusive_or_shared` booked as shared) may include guests: party size = 1 + guests and must not exceed the free places for the whole period. Exclusive bookings record no guests.                                                                                                                                                                     | guests ≥ 0                           | Approved   |
| BR-018 | Waitlist: only for resources with limited capacity. Entries for a resource are served first-in-first-out. When capacity frees up (cancellation or early end) for a waiting entry's requested period and party size, that user gets an offer; on decline or expiry the next eligible entry is offered. Accepting creates the reservation via `create_reservation()` with all rules applied. | offer valid 30 min (editable)        | Approved   |

## Status lifecycle of a reservation

```mermaid
stateDiagram-v2
    [*] --> booked
    booked --> cancelled: user cancels before or during reservation
    booked --> checked_in: optional user check-in
    booked --> completed: user ends early or reservation ends
    checked_in --> completed: user checks out or reservation ends
    checked_in --> cancelled: user cancels during reservation
    cancelled --> [*]
    completed --> [*]
```

Only `booked` and `checked_in` reservations occupy capacity (party size places for shared bookings,
all places for exclusive bookings). A reservation that was not checked in
remains valid until it is cancelled/ended by its owner or reaches its scheduled end.
