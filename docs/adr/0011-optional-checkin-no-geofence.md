# ADR-0011 – Optional check-in without geofencing

- **Status:** Accepted
- **Date:** 2026-12-18
- **Supersedes:** ADR-0007

## Context

Location permission is not an acceptable prerequisite for using shared amenities. Check-in should
remain useful as an occupancy indicator, but must be optional (FR-CHK-002, FR-CHK-004). A missed
check-in must not invalidate a reservation or trigger a no-show penalty (BR-010, BR-011).

## Decision

- Remove geofence checks and all device-location collection for check-in.
- Check-in is optional for every resource. Prompt the reservation owner at the reservation start
  and show whether the owner has checked in (FR-CHK-002, FR-BOOK-001).
- Do not automatically release a reservation or apply a penalty for missing check-in.
- Let the owner cancel or end their own reservation during its reserved period; release its unused
  time immediately (BR-008). Early end is available whether or not the owner checked in.
- Remove the mid-reservation location/"Still there?" prompt and geofence settings (FR-CHK-005,
  FR-CHK-006 are deprecated).

## Alternatives considered

- Keep geofence verification with a manual fallback – rejected; the owner wants the feature removed
  completely.
- Automatically release unchecked reservations – rejected; check-in is optional and reservations
  must remain valid.

## Consequences

- No location permission, coordinates, geofence settings or location-derived check-in metadata are
  needed.
- Capacity remains occupied until the owner ends/cancels the reservation or it reaches its
  scheduled end.
- UI and notifications must distinguish checked-in from not-checked-in without making check-in a
  condition of a valid reservation.
