# FR-RES – Resource Administration

### FR-RES-001 – Manage resources

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Admins can create, edit, reorder and deactivate resources with all attributes listed in the
[resource catalog](../03-resource-catalog.md).

**Acceptance criteria**

- Names are required in the default language (hu); missing translations fall back to hu, then en.
- Capacity must be 1 for `exclusive` mode, ≥ 1 or unlimited for `shared` mode and ≥ 2 for
  `exclusive_or_shared` mode. Resources with unlimited capacity have no waitlist (BR-018).
- Changing rules does not invalidate existing reservations; new rules apply to new bookings only.

### FR-RES-002 – Deactivate resource

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

A deactivated resource disappears from the tenant UI and accepts no new bookings. The admin is
asked whether to cancel existing future reservations (with notification) or keep them.

### FR-RES-003 – Per-resource rules

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Min/max duration (default minimum 10 min, BR-002), opening hours per weekday (BR-004), cleaning
windows (BR-016, FR-RES-006), advance window (BR-005), lead time (BR-019) and season start/end day
(BR-020) are configurable per resource by admins
(defaults in [BR](../06-business-rules.md)). There are no predefined time blocks (BR-015).
Check-in is optional for every reservation and is not a per-resource booking requirement.

**Acceptance criteria**

- Given an admin changes the opening hours or advance window of a resource, then new bookings are
  validated against the new values without a code change or deployment.
- Given an admin sets a season start and end day, then bookings outside the season are rejected; given
  the season is cleared, then the resource is bookable all year.
- Given a resource with a lead time, then a booking starting sooner than that is rejected.

### FR-RES-004 – Maintenance windows

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

Admins can block a resource for a time range with an optional reason (e.g. "Repair"). Overlapping
existing reservations are listed and can be cancelled with notification.

**Acceptance criteria**

- Given a resource with an active maintenance window, residents still see the resource, visibly
  marked as under maintenance; the reason is shown when one was provided.
- Given a maintenance window, then affected time slots cannot be booked.
- Given no maintenance reason, then the maintenance state is still clearly shown without an empty
  or misleading reason.

### FR-RES-005 – Resource images

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Could    | v1      |

An optional image per resource (Supabase Storage, ≤ 500 KB, resized on upload).

### FR-RES-006 – Cleaning windows

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Resources are cleaned by staff. Admins manage recurring cleaning windows per resource and weekday
(from–to). Cleaning windows block bookings (BR-016) and are shown as information ("Cleaning") in
the booking view (FR-BOOK-001).

**Acceptance criteria**

- Given a sauna cleaning window Mon 13:00–14:00, then a booking overlapping it is rejected and the
  timeline shows "Cleaning" for that period.
- Given an admin adds a cleaning window overlapping existing reservations, then the affected
  reservations are listed and can be cancelled with notification (as in FR-RES-004).
