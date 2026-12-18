# FR-WL – Whitelist (allowed e-mails)

### FR-WL-001 – Manage whitelist entries

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Admins can add, edit and deactivate whitelist entries: e-mail, apartment code
(`<building_letter><floor><apartment_no>`, e.g. `E23`; shown on the user's profile, FR-PROF-001),
display label (e.g. "Building B / 4th floor"), role (`tenant` / `admin`), active flag, note.

**Acceptance criteria**

- Given an admin, when they add an e-mail that already exists (case-insensitive), then a validation
  error is shown and no duplicate is created.
- Given an admin deactivates an entry, then that user immediately loses data access (FR-AUTH-003)
  and their future reservations are cancelled with a notification (BR-012).
- Every change is written to the audit log (FR-ADM-004).

### FR-WL-002 – Bulk import

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Should   | MVP     |

Admins can paste or upload a CSV (`email,apartment_code,label,role`) to add many entries at once,
with a preview showing new / duplicate / invalid rows before committing.

### FR-WL-003 – Search & filter

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Should   | MVP     |

The whitelist view supports search by e-mail/apartment code/label and filtering by role, active
status and "has signed in".

### FR-WL-004 – Last admin protection

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

The system prevents deactivating or demoting the last active admin.

### FR-WL-005 – Bootstrap admin

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

The first admin e-mail is set via a deployment secret / one-off SQL (never committed to the public
repo), documented in the setup guide.
