# ADR-0012 – Flexible times, party-size capacity and waitlist offers

- **Status:** Proposed
- **Date:** 2026-12-18

## Context

Owner feedback (2026-12-18) changes the booking model decided in ADR-0006:

- No predefined time blocks; start/end in 5-minute steps, minimum 10 min (BR-015, BR-002).
- Shared bookings carry a party size (1 + guests) (BR-017); the sauna can be booked exclusively or
  shared (`exclusive_or_shared`), the pool has unlimited capacity (BR-014).
- Recurring cleaning windows block bookings (BR-016, FR-RES-006).
- A FIFO waitlist with time-limited accept/decline offers (BR-018, FR-BOOK-008, FR-NOTIF-008).

ADR-0006's guarantees (DB-only writes, exclusion constraint, row lock for shared resources) still
hold, but its "concurrent count per slot" check no longer fits.

## Decision

Refines ADR-0006 (which remains in force otherwise):

- `resources.slot_minutes` is dropped; `settings.time_step_minutes` (5) is validated in
  `create_reservation()`. Periods stay `tstzrange` `[)`.
- `booking_mode` gains `exclusive_or_shared`; `capacity` becomes nullable (null = unlimited).
  `reservations.party_size` (≥ 1) is stored; exclusive bookings use `party_size = 1` and
  `exclusive = true`, so the existing exclusion constraint also prevents overlapping exclusive
  sauna bookings.
- Under the resource row lock, `create_reservation()` rejects (a) a shared booking overlapping an
  exclusive one, (b) an exclusive booking overlapping any booking, and (c) a shared booking where
  the maximum sum of `party_size` over any instant of the period would exceed `capacity`.
- `resource_cleaning_windows` (weekday, from–to) are checked like maintenance windows.
- `waitlist_entries` are written only via SECURITY DEFINER RPCs. `cancel_reservation` /
  `check_out` call a matcher that offers the freed capacity to the first fitting waiting entry and
  enqueues an FR-NOTIF-008 notification in the outbox (ADR-0013). A pg_cron job expires offers
  after `settings.waitlist_offer_minutes` and offers the next entry. Accepting calls
  `create_reservation()`; a rule violation counts as a decline.
- Reservation owners are exposed to tenants only through a SECURITY DEFINER view/RPC applying
  profile visibility (FR-PROF-005); `profiles` RLS stays owner-only.

## Alternatives considered

- Keep slots and only shrink them to 5 min – contradicts the owner's "flexible, not predefined blocks".
- Model guests as separate reservations – inflates BR-006/BR-007 counts and complicates cancellation.
- Client-side waitlist polling – unfair (fastest client wins) and not enforceable server-side.

## Consequences

- New migration (append-only) + regenerated types; pgTAP tests for party-size capacity, sauna mode
  conflicts, cleaning windows, 5-minute steps and waitlist FIFO/expiry.
- The `booking-rules-engine` skill and BR error codes must be updated with the implementation.
- Availability UI becomes a timeline instead of a slot grid.
