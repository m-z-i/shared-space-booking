---
name: geofence-checkin
description: 'Location-based check-in/check-out with foreground geolocation, server-side haversine geofence check, privacy rules (never store coordinates), permission UX and testing with fake positions. Use when working on check-in, check-out, no-show release, "still there?" prompts or geolocation bugs.'
---

# Geofence check-in

## Rules (ADR-0007, FR-CHK-*)

- Read location only after a user action: `navigator.geolocation.getCurrentPosition(cb, err, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })`.
- Send `{ lat, lng, accuracy }` to RPC `check_in(p_reservation_id, p_lat, p_lng, p_accuracy)`; the DB computes distance and stores
  only `checkin_inside`, `checkin_distance_m` (rounded to 10 m), `checkin_accuracy_m`, `checkin_method`.
- **Never** store/log coordinates in DB, analytics, Sentry breadcrumbs or console.
- Inside test: `distance − least(accuracy, 100) ≤ settings.geofence_radius_m`.
- Permission denied / unavailable → offer manual check-in (`p_lat`/`p_lng` null → method `manual`).
- Check-in window BR-010: `[start − 10 min, start + 15 min]`.

## Client helper (`src/features/checkin/geolocation.ts`)

- Wrap `getCurrentPosition` in a Promise; map `GeolocationPositionError` codes to i18n keys
  (`checkin.error.denied|unavailable|timeout`).
- Feature-detect `'geolocation' in navigator`; on iOS explain Settings → Safari → Location if denied.

## Testing

- Unit: distance/inside calculation mirrors SQL (`model.ts`), tested with known coordinate pairs.
- pgTAP: inside, outside, accuracy edge, manual, outside window, other user's reservation.
- Playwright: `context.grantPermissions(['geolocation'])`, `context.setGeolocation({ latitude: 47.0, longitude: 19.0 })`
  (fake coordinates matching seed settings – never the real complex location).
