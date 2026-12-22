# ADR-0006 – Booking rules & concurrency in the database

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Double bookings must be impossible even with concurrent requests, and the client is untrusted.

## Decision

- Reservations are written **only** through `SECURITY DEFINER` functions with `set search_path = ''`:
  `create_reservation`, `cancel_reservation`, `check_in`, `check_out`. Tenants have SELECT-only RLS
  on `reservations`.
- **Exclusive resources:** exclusion constraint on `reservations`
  `EXCLUDE USING gist (resource_id WITH =, period WITH &&) WHERE (exclusive AND status IN ('booked','checked_in'))`
  (`btree_gist`). The `exclusive` flag is copied from the resource on insert.
- **Shared resources (gym, capacity 5):** `create_reservation` takes `SELECT … FOR UPDATE` on the
  resource row (serialising bookings per resource) and checks the maximum concurrent count per slot.
- All business rules BR-001…BR-014 are validated in `create_reservation`, raising errors with stable
  codes (`SSB01`…) that the client maps to localized messages.
- Time arithmetic uses `settings.timezone` (default Europe/Budapest, admin-editable), stored as `timestamptz`/`tstzrange` `[)`.

## Consequences

- pgTAP tests are the primary safety net for rules (`supabase/tests/`).
- The UI may pre-validate for UX, but the DB is authoritative.
