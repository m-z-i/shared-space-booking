# FR-ADM – Administration

The admin section is a separate area of the PWA (`/admin`), visible only to users with role `admin`.
All admin operations are enforced server-side (RLS / SECURITY DEFINER functions checking the role),
never only by hiding UI.

### FR-ADM-001 – Admin dashboard

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Should   | MVP     |

Overview: today's reservations per resource, upcoming maintenance, no-shows this week, e-mail budget
usage today, last backup status.

### FR-ADM-002 – Reservation management

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Admins can list/filter all reservations (resource, user, date, status) and cancel any reservation
with a reason, which is sent to the affected user (FR-NOTIF-004).

### FR-ADM-003 – Settings

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Global settings: complex geofence (FR-CHK-006), timezone (default Europe/Budapest), global booking
limits (BR-006, BR-007), no-show penalty (BR-011), daily e-mail budget (FR-NOTIF-007).

### FR-ADM-004 – Audit log

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

All admin actions and security-relevant events (whitelist changes, role changes, admin
cancellations, settings changes) are recorded with actor, timestamp, action and before/after
values. Read-only, retained 12 months.

### FR-ADM-005 – Usage statistics

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Could    | v1      |

Utilisation per resource/weekday/hour, no-show rate, active users; CSV export.

### FR-ADM-006 – Penalty management

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Should   | v1      |

Admins can view and lift booking blocks caused by BR-011.
