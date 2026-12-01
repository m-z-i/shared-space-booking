# FR-CHK – Check-in / Check-out (location based)

> **Platform constraint (ADR-0007):** a PWA can only read the device location while the app is open
> in the foreground (no background geolocation, especially on iOS). All location checks are therefore
> user-initiated or triggered by the user opening a notification.

### FR-CHK-001 – Location permission

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

The app asks for location permission **only when the user first checks in** (not on startup), with
an explanation screen beforehand. If permission is denied the user can still check in manually with
a confirmation ("I am at the amenity"), which is flagged as `manual` for admin statistics.

### FR-CHK-002 – Check-in

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Within the check-in window (BR-010) the reservation shows a "Check in" button. On tap the app reads
the location once (high accuracy, timeout 15 s) and the server verifies it is inside the complex
geofence (settings: centre + radius, default 150 m).

**Acceptance criteria**

- Given a position inside the geofence (distance − accuracy ≤ radius), then status becomes `checked_in`.
- Given a position outside the geofence, then the user sees the distance and may retry; after 2
  failed attempts a manual check-in is offered (FR-CHK-001).
- Only the result (`inside: true/false`, rounded distance, accuracy, method) is stored – never raw coordinates (NFR-PRIV-002).

### FR-CHK-003 – Automatic release of no-shows

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

If a reservation requiring check-in is not checked in by the end of the check-in window
(start + 15 min, BR-010) it is automatically set to `no_show` and the remaining time becomes
bookable. The user is notified (push). No-shows count towards BR-011.

### FR-CHK-004 – Manual check-out (early leave)

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

While checked in, the user can tap "Check out" to end the reservation early; the remaining time is
released immediately and the status becomes `completed` with the actual end time.

### FR-CHK-005 – "Still there?" prompt

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Should   | MVP     |

For reservations longer than 60 minutes, a push notification at mid-time asks "Still using
{resource}?". Opening it performs a location check:

- inside geofence → nothing changes;
- outside geofence → the user is asked to confirm early check-out (one tap);
- no response → nothing changes (we never release a checked-in reservation without user action).

### FR-CHK-006 – Geofence settings

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Admins set the complex location (lat/lng picked on a map or typed) and radius (50–500 m). The
complex coordinates are stored in the database (not in the public repo).
