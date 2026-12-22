# FR-CHK – Check-in / Check-out (optional, no location)

Check-in is an optional reservation status, not proof of location. The application never requests
device location. Missing check-in does not invalidate a reservation or cause an automatic release
or penalty.

### FR-CHK-001 – Location permission (Deprecated)

| Status     | Priority          | Release |
| ---------- | ----------------- | ------- |
| Deprecated | Won't (this time) | –       |

No location permission is requested. This requirement is superseded by ADR-0011.

### FR-CHK-002 – Optional check-in

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

The tenant can check in to their own reservation during its reserved period. At reservation start,
the app prompts the tenant to check in. Check-in is optional; the reservation remains valid if the
tenant does not check in. No location is requested or used.

**Acceptance criteria**

- Given the tenant's own reservation is active, when they choose "Check in", then its status is
  shown as checked in.
- Given a reservation starts, then the tenant is prompted to check in.
- Given the tenant does not check in, then their reservation remains valid through its scheduled
  end unless they cancel/end it.
- Given a reservation appears in availability, then its check-in state is distinguishable by text
  or icon as well as color.

### FR-CHK-003 – Automatic release of no-shows (Deprecated)

| Status     | Priority          | Release |
| ---------- | ----------------- | ------- |
| Deprecated | Won't (this time) | –       |

Not checking in does not release a reservation or create a no-show. The tenant may cancel or end
their reservation under BR-008.

### FR-CHK-004 – End reservation early

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

The tenant can end their own reservation early, whether or not they checked in. The unused time is
released immediately and the reservation is completed with its actual end time.

**Acceptance criteria**

- Given the tenant's own active reservation, whether checked in or not, when they end it early,
  then its unused time becomes bookable immediately.
- Given a different tenant's reservation, then the user cannot end it.

### FR-CHK-005 – "Still there?" prompt (Deprecated)

| Status     | Priority          | Release |
| ---------- | ----------------- | ------- |
| Deprecated | Won't (this time) | –       |

No mid-reservation location check or "Still there?" prompt is used.

### FR-CHK-006 – Geofence settings (Deprecated)

| Status     | Priority          | Release |
| ---------- | ----------------- | ------- |
| Deprecated | Won't (this time) | –       |

Geofence settings are not collected or stored.
