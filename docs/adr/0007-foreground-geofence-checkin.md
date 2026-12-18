# ADR-0007 – Foreground-only geofence check-in

- **Status:** Superseded by ADR-0011
- **Date:** 2026-11-30

## Context

Requirement: confirm presence at reservation start, release no-shows, and release early when the
user leaves. PWAs cannot access location in the background (iOS has no background geolocation or
background sync for PWAs; Android only while a page is open).

## Decision

- Location is read **only on explicit user action** (check-in, or opening a "Still there?"
  notification) with `navigator.geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000 })`.
- The client sends lat/lng/accuracy to `check_in()` / `presence_check()`; the DB computes the
  haversine distance to the complex centre and stores only `inside`, rounded distance, accuracy and
  method. Coordinates are never persisted or logged.
- Inside if `distance − min(accuracy, 100) ≤ radius`.
- No-shows are released by pg_cron (every minute, SQL only).
- Early leave: explicit "Check out" button; mid-reservation "Still there?" push; we **never**
  release a checked-in reservation without user action.
- Permission denied → manual check-in flagged `manual`.

## Consequences

- No continuous tracking → better privacy and battery; simpler GDPR story.
- Some early departures are not detected automatically; accepted trade-off.
