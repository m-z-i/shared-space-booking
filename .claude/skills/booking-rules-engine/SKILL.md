---
name: booking-rules-engine
description: 'How booking business rules (BR-001..BR-014), slot validation, capacity and double-booking prevention are implemented in Postgres create_reservation(). Use when changing booking rules, adding a rule, debugging "slot taken"/rule violation errors, or touching reservations, opening hours or maintenance windows.'
---

# Booking rules engine

## Where things live

| Concern                    | Location                                                                   |
| -------------------------- | -------------------------------------------------------------------------- |
| Rule values (per resource) | `public.resources` columns, `public.resource_opening_hours`                |
| Rule values (global)       | `public.settings` singleton                                                |
| Validation + insert        | `public.create_reservation(p_resource_id, p_starts_at, p_ends_at)`         |
| Exclusive overlap guard    | `reservations_no_overlap_excl` exclusion constraint                        |
| Shared capacity guard      | `FOR UPDATE` lock on resource row + per-slot count in `create_reservation` |
| No-show release            | `public.release_no_shows()` via pg_cron every minute                       |
| Error → message            | `src/locales/*/errors.json` keys `SSBnn`                                   |
| Docs                       | `docs/requirements/06-business-rules.md`, ADR-0006                         |

## Error codes

| Code  | Message                  | Rule                                 |
| ----- | ------------------------ | ------------------------------------ |
| SSB00 | not_allowed              | FR-AUTH-003                          |
| SSB01 | resource_unavailable     | inactive/unknown resource            |
| SSB02 | invalid_slot             | BR-001                               |
| SSB03 | invalid_duration         | BR-002                               |
| SSB04 | in_past                  | BR-003                               |
| SSB05 | outside_opening_hours    | BR-004                               |
| SSB06 | beyond_advance_window    | BR-005                               |
| SSB07 | too_many_future_bookings | BR-006                               |
| SSB08 | daily_limit_reached      | BR-007                               |
| SSB09 | maintenance              | BR-009                               |
| SSB10 | slot_taken               | BR-014 (exclusive)                   |
| SSB11 | capacity_reached         | BR-014 (shared)                      |
| SSB12 | booking_blocked          | BR-011                               |
| SSB13 | overlapping_own_booking  | BR-013                               |
| SSB14 | invalid_range            | bad query range / coordinates        |
| SSB20 | not_found                | reservation id not visible to caller |
| SSB21 | invalid_state            | wrong status for the operation       |
| SSB22 | outside_checkin_window   | BR-010                               |
| SSB23 | outside_geofence         | FR-CHK-002 (detail = distance in m)  |
| SSB24 | already_started          | BR-008                               |
| SSB30 | last_admin               | FR-WL-004                            |

Always check the latest migration for the authoritative list before adding a code, and add new codes
to `KNOWN_CODES` in `src/lib/rpc-errors.ts` plus `errors.json` in all locales.

## Adding or changing a rule

1. Update `06-business-rules.md` (value as `Proposed` unless confirmed) and the requirement.
2. If the value is configurable, add a column (resource) or settings field via a **new** migration.
3. Re-create `create_reservation` in the new migration (`create or replace function`) with the extra check, in this order:
   auth → resource → slot/duration → time window → limits → maintenance → capacity → insert.
4. Add pgTAP cases (boundary: exactly at limit, one over; timezone: DST change days in Europe/Budapest).
5. Add the error key to all locales; map in UI.

## Timezone traps

- Opening hours are local (`settings.timezone`); compare `(ts at time zone tz)::time`.
- A reservation must not span midnight (enforced by opening hours ending ≤ 24:00).
- DST days have 23/25 hours – test last Sunday of March and October.
