# FR-ADM – Administration

The admin section is a separate area of the PWA (`/admin`), visible only to users with role `admin`.
All admin operations are enforced server-side (RLS / SECURITY DEFINER functions checking the role),
never only by hiding UI.

### FR-ADM-001 – Admin dashboard

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

Overview: today's reservations per resource, upcoming maintenance, check-in status, e-mail budget
usage today, last backup status.

### FR-ADM-002 – Reservation management

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Admins can list/filter all reservations (resource, user, apartment code, date, status) with full
owner details regardless of profile visibility, and cancel any reservation with a reason, which is
sent to the affected user (FR-NOTIF-004).

### FR-ADM-003 – Settings

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Global settings: timezone (default Europe/Budapest), global booking limits (BR-006, BR-007), waitlist
offer time (BR-018, default 30 min), daily e-mail budget (FR-NOTIF-007) and the switch for e-mail +
password sign-in (FR-AUTH-007, default off) and the whitelist switch (FR-WL-007, default on). These defaults are
administrator-editable without a code change. Opening hours, cleaning windows and seasons are
local times in the configured timezone and do not move when it changes; keeping them in line after
a timezone change is the administrators' responsibility (OQ-023). Per-resource duration limits, opening hours, cleaning
windows, advance windows, lead times and seasons are editable under FR-RES-003.

### FR-ADM-004 – Audit log

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

All admin actions and security-relevant events (whitelist changes, role changes, admin
cancellations, settings changes) are recorded with actor, timestamp, action and before/after
values. Read-only, retained 12 months.

### FR-ADM-005 – Usage statistics

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Could    | v1      |

Utilisation per resource/weekday/hour, check-in rate, active users; CSV export.

### FR-ADM-006 – Penalty management

| Status     | Priority          | Release |
| ---------- | ----------------- | ------- |
| Deprecated | Won't (this time) | –       |

Booking blocks and penalties for not checking in are not used (BR-011).
