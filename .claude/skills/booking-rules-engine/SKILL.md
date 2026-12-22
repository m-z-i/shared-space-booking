---
name: booking-rules-engine
description: 'How booking business rules (BR-002..BR-024), flexible 5-minute times, party-size capacity, the waitlist and double-booking prevention are implemented in Postgres. Use when changing booking rules, adding a rule, debugging "time just taken"/rule violation errors, or touching reservations, the waitlist, opening hours, cleaning or maintenance windows.'
---

# Booking rules engine

## Where things live

| Concern                       | Location                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| Rule values (per resource)    | `public.resources`, `public.resource_opening_hours`, `public.resource_cleaning_windows`        |
| Rule values (global)          | `public.settings` singleton (limits, time step, grace, offer time, timezone)                   |
| All rule checks               | `public.assert_booking_rules()` (internal), shared by every write below                        |
| Free places / exclusivity     | `public.availability_error()` (internal): `SSB10`/`SSB11` or null                              |
| Create                        | `create_reservation(resource, starts, ends, party_size, exclusive)`                            |
| Quick start                   | `quick_start(resource, minutes, party_size, exclusive)` (BR-021, BR-022, BR-024)               |
| Extend / move                 | `extend_reservation(id, minutes)` (BR-023), `modify_reservation(id, starts, ends)`             |
| Cancel / end early / check-in | `cancel_reservation`, `check_out`, `check_in`                                                  |
| Waitlist                      | `join_waitlist`, `leave_waitlist`, `accept_waitlist_offer`, `decline_waitlist_offer`           |
| Offer matching                | `offer_waitlist(resource)` (internal), `process_waitlist()` via pg_cron every minute           |
| Availability for the UI       | `get_occupancy(from, to, resource)`: reservations with owner visibility, maintenance, cleaning |
| Exclusive overlap guard       | `reservations_no_overlap_excl` exclusion constraint                                            |
| Error → message               | `src/locales/*/errors.json` keys `SSBnn`, `KNOWN_CODES` in `src/lib/rpc-errors.ts`             |
| Docs                          | `docs/requirements/06-business-rules.md`, ADR-0006, ADR-0012                                   |

Migrations: `20261130000200_booking_functions.sql` (base), then `20261222000100…500` (rules, quick
start/extend, waitlist, cancel/end/move, occupancy). Later files replace earlier function versions.

## Concurrency (ADR-0006)

Every write locks the **resource row first** (`for update`), then the reservation or waitlist row
(`lock_reservation()`, `lock_own_waitlist_entry()`). Keep this order in new functions to avoid
deadlocks. The exclusion constraint is the final guard for exclusive bookings; map
`exclusion_violation` to `SSB10`.

## Rule order in `assert_booking_rules`

resource active → time step (BR-015) → duration (BR-002) → party size / mode (BR-017, BR-014) →
[new start only: lead time BR-019 or past/grace BR-003, advance window BR-005] → opening hours
(BR-004) → season (BR-020) → cleaning (BR-016) → maintenance (BR-009) → [limits: BR-006, BR-007] →
own overlap (BR-013) → [availability: BR-014/BR-017].

Flags: `p_new_start` (false when extending), `p_check_limits` (false when extending or joining a
waitlist), `p_check_availability` (false when joining a waitlist), `p_ignore_id` (the reservation
being moved/extended never blocks itself and counts once for limits).

## Capacity (BR-014, BR-017)

- `exclusive` resources: `exclusive = true`, party size 1.
- `shared` resources: sum of `party_size` of overlapping active reservations + new party ≤ `capacity`;
  `capacity` null (pool) = unlimited, no waitlist.
- `exclusive_or_shared` (sauna): exclusive needs no overlapping reservation at all; shared needs no
  overlapping exclusive reservation and enough places.
- Peak use is evaluated at the period start and every overlapping reservation start, so it does not
  depend on the time step.

## Waitlist (BR-018)

FIFO by `queue_no`. An entry is offered only when its **whole** period has room; open offers count
as taken during matching. Offers expire after `settings.waitlist_offer_minutes`, at the latest at
the requested start. A failed accept is returned as `status = 'declined'` with `decline_reason =
'SSBnn'` (not an exception, because the decline must be stored) and passes the offer on. Entries
are deleted once their start has passed (privacy).

## Error codes

| Code  | Message                  | Rule                                         |
| ----- | ------------------------ | -------------------------------------------- |
| SSB00 | not_allowed              | FR-AUTH-003                                  |
| SSB01 | resource_unavailable     | inactive/unknown resource                    |
| SSB02 | invalid_time_step        | BR-015                                       |
| SSB03 | invalid_duration         | BR-002                                       |
| SSB04 | in_past                  | BR-003                                       |
| SSB05 | outside_opening_hours    | BR-004                                       |
| SSB06 | beyond_advance_window    | BR-005                                       |
| SSB07 | too_many_future_bookings | BR-006                                       |
| SSB08 | daily_limit_reached      | BR-007                                       |
| SSB09 | maintenance              | BR-009                                       |
| SSB10 | slot_taken               | BR-014 (exclusive conflict)                  |
| SSB11 | capacity_reached         | BR-014, BR-017 (places)                      |
| SSB13 | overlapping_own_booking  | BR-013                                       |
| SSB14 | invalid_range            | bad query range                              |
| SSB15 | before_lead_time         | BR-019                                       |
| SSB16 | outside_season           | BR-020                                       |
| SSB17 | cleaning_window          | BR-016                                       |
| SSB18 | invalid_party_size       | BR-017                                       |
| SSB19 | invalid_booking_mode     | BR-014                                       |
| SSB20 | not_found                | reservation id not visible to caller         |
| SSB21 | invalid_state            | wrong status or time for the operation       |
| SSB22 | outside_checkin_window   | BR-010                                       |
| SSB24 | already_started          | FR-BOOK-005 (moving a started reservation)   |
| SSB25 | quick_start_unavailable  | BR-024                                       |
| SSB26 | waitlist_not_available   | FR-BOOK-008 (unlimited resource)             |
| SSB27 | waitlist_limit           | BR-018 (max active entries)                  |
| SSB28 | offer_not_available      | FR-BOOK-008 (not offered, expired, declined) |
| SSB29 | waitlist_entry_not_found | entry id not visible to caller               |
| SSB30 | last_admin               | FR-WL-004                                    |

SSB12 and SSB23 are retired and must never be reused. Always check the latest migration before
adding a code, and add new codes to `KNOWN_CODES` in `src/lib/rpc-errors.ts` plus `errors.json`
in all locales.

## Adding or changing a rule

1. Update `06-business-rules.md` and the requirement; values the owner has not confirmed are `Proposed`.
2. If the value is configurable, add a column (resource) or settings field.
3. Re-create `assert_booking_rules` in a new migration (`create or replace function`) with the check
   in the order above, and decide which flags skip it.
4. Add pgTAP cases (exactly at the limit, one over; a positive and a negative case per rule;
   timezone: DST days in Europe/Budapest).
5. Add the error key to all locales and to `KNOWN_CODES`.

## Testing traps

- `now()` is fixed for the whole test transaction; build "now" cases from it (see
  `supabase/tests/100_quick_start_extend.test.sql`, which uses a fixed-offset timezone so the local
  time is always midday).
- Entries created in one transaction share `created_at`; order by `queue_no`.
- Opening hours, cleaning windows and seasons are local (`settings.timezone`); a reservation must not
  span midnight.
- `npm run test:db:lite` runs the same files on PGlite; CI runs the real `supabase test db`.
