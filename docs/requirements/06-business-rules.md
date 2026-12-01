# 06 – Business Rules

> All values below are **Proposed** defaults – they need owner confirmation (see
> [14-open-questions.md](14-open-questions.md)). They are stored as data (per-resource columns or
> global settings), so changing them does not require a code change.

## Per-resource defaults

| Resource          | Slot (BR-001) | Min / Max duration (BR-002) | Opening hours (BR-004) | Advance window (BR-005) | Check-in required |
| ----------------- | ------------: | --------------------------: | ---------------------- | ----------------------: | :---------------: |
| Fitness bicycles  |        30 min |                 30 / 60 min | 06:00–22:00 daily      |                  7 days |         ✓         |
| Treadmills        |        30 min |                 30 / 60 min | 06:00–22:00 daily      |                  7 days |         ✓         |
| Elliptical        |        30 min |                 30 / 60 min | 06:00–22:00 daily      |                  7 days |         ✓         |
| Gym space (cap 5) |        30 min |                 60 / 90 min | 06:00–22:00 daily      |                  7 days |         ✓         |
| Relax room        |        60 min |                60 / 180 min | 08:00–22:00 daily      |                 14 days |         ✓         |
| Sauna             |        30 min |                90 / 120 min | 14:00–22:00 daily      |                  7 days |         ✓         |
| BBQ space         |        60 min |               120 / 240 min | 10:00–22:00 daily      |                 30 days |         –         |

BBQ space and relax room have `allow_parallel_booking` set, so the same person may book both for
overlapping times (BR-013).

## Rules

| ID     | Rule                                                                                                                                        | Default        | Status   |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | -------- |
| BR-001 | Reservations start and end on slot boundaries of the resource.                                                                              | see table      | Proposed |
| BR-002 | Duration is between the resource's min and max duration.                                                                                    | see table      | Proposed |
| BR-003 | Reservations cannot start in the past. Booking a slot that has already started is allowed until 10 min into the slot (for spontaneous use). | 10 min grace   | Proposed |
| BR-004 | Reservations lie fully within the resource's opening hours for that weekday (complex timezone).                                             | see table      | Proposed |
| BR-005 | Start lies within the resource's advance window.                                                                                            | see table      | Proposed |
| BR-006 | A person may hold at most N future (booked/checked-in) reservations in total.                                                               | N = 3          | Proposed |
| BR-007 | A person may hold at most M reservations per resource per calendar day.                                                                     | M = 1          | Proposed |
| BR-008 | Cancellation is free any time before the start. After the start, the user checks out instead.                                               | –              | Proposed |
| BR-009 | No booking overlaps a maintenance window of the resource.                                                                                   | –              | Proposed |
| BR-010 | Check-in window: from 10 min before start until 15 min after start.                                                                         | −10 / +15 min  | Proposed |
| BR-011 | No-show penalty: 3 no-shows within 30 days block new bookings for 7 days (admin can lift).                                                  | 3 / 30 d / 7 d | Proposed |
| BR-012 | When a user is removed from the whitelist, their future reservations are cancelled.                                                         | –              | Proposed |
| BR-013 | A person cannot hold overlapping reservations on two different resources at the same time (except BBQ + relax room).                        | –              | Proposed |
| BR-014 | Exclusive resources: 1 reservation at a time. Shared resources: at most `capacity` concurrent reservations.                                 | gym = 5        | Approved |

## Status lifecycle of a reservation

```mermaid
stateDiagram-v2
    [*] --> booked
    booked --> cancelled: user/admin cancels before start
    booked --> checked_in: check-in within window
    booked --> no_show: window ends without check-in
    booked --> completed: end time reached (no check-in required)
    checked_in --> completed: check-out or end time reached
    cancelled --> [*]
    no_show --> [*]
    completed --> [*]
```

Only `booked` and `checked_in` reservations occupy capacity.
