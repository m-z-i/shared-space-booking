# FR-RES – Resource Administration

### FR-RES-001 – Manage resources

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Admins can create, edit, reorder and deactivate resources with all attributes listed in the
[resource catalog](../03-resource-catalog.md).

**Acceptance criteria**

- Names are required in the default language (hu); missing translations fall back to hu, then en.
- Capacity must be 1 for `exclusive` mode and ≥ 1 for `shared` mode.
- Changing rules does not invalidate existing reservations; new rules apply to new bookings only.

### FR-RES-002 – Deactivate resource

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

A deactivated resource disappears from the tenant UI and accepts no new bookings. The admin is
asked whether to cancel existing future reservations (with notification) or keep them.

### FR-RES-003 – Per-resource rules

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Slot length, min/max duration, opening hours per weekday, advance window and check-in requirement
are configurable per resource (defaults in [BR](../06-business-rules.md)).

### FR-RES-004 – Maintenance windows

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Should   | MVP     |

Admins can block a resource for a time range with a reason (e.g. "Repair"). Overlapping existing
reservations are listed and can be cancelled with notification.

### FR-RES-005 – Resource images

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Could    | v1      |

An optional image per resource (Supabase Storage, ≤ 500 KB, resized on upload).
