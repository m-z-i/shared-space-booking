# FR-WL – Whitelist (allowed e-mails)

### FR-WL-001 – Manage whitelist entries

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Admins can add, edit and deactivate whitelist entries: e-mail, apartment code
(`<building_letter><floor><apartment_no>`, e.g. `E23`; shown on the user's profile, FR-PROF-001),
display label (e.g. "Building B / 4th floor"), role (`tenant` / `admin`), active flag, note.

**Acceptance criteria**

- Given an admin, when they add an e-mail that already exists (case-insensitive), then a validation
  error is shown and no duplicate is created.
- Given an admin deactivates an entry, then that user immediately loses data access (FR-AUTH-003)
  and their running and future reservations are cancelled with a notification, unless the admin chose to
  transfer them (BR-012, FR-WL-006).
- Given an apartment code that does not match `^[A-Z][0-9]{2,4}$`, then the entry is rejected.
- Given role `tenant` without an apartment code, then the entry is rejected; for `admin` it is optional.
- Every change is written to the audit log (FR-ADM-004).

### FR-WL-002 – Bulk import

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

Admins can paste or upload a CSV (`email,apartment_code,label,role`) to add many entries at once,
with a preview showing new / duplicate / invalid rows before committing.

### FR-WL-003 – Search & filter

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

The whitelist view supports search by e-mail/apartment code/label and filtering by role, active
status and "has signed in".

### FR-WL-004 – Last admin protection

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

The system prevents deactivating or demoting the last active admin.

### FR-WL-005 – Bootstrap admin

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

The first admin e-mail is set via a deployment secret / one-off SQL (never committed to the public
repo), documented in the setup guide.

### FR-WL-006 – Transfer reservations on removal

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

When deactivating a user, the admin can transfer all their running and future reservations to another
user, for example another member of the same household. Without a transfer they are cancelled.

**Acceptance criteria**

- Given a user with running or future reservations, when an admin deactivates them, then the admin sees the
  number of reservations and chooses "cancel" (default) or "transfer".
- Given "transfer", then the target must be a different, active user who has already signed in.
- Given a confirmed transfer, then deactivation and transfer happen in one transaction: either all
  reservations move or nothing changes, and no slot becomes free in between.
- Given a completed transfer, then the new owner is notified (FR-NOTIF-004) and the change is written to the
  audit log (FR-ADM-004).

**Notes / links:** BR-012, OQ-018

### FR-WL-007 – Switch the whitelist off and on

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

Admins can switch the whitelist off in the settings (FR-ADM-003), so anyone with a Google, Facebook or
Microsoft account can join, and switch it on again, which removes every account without an active entry
with its data (BR-026).

**Acceptance criteria**

- Given the whitelist is on (default), then access works as in FR-AUTH-003.
- Given the whitelist is off, when a social-login account without an entry signs in, then it gets access
  as a tenant without an apartment code.
- Given the whitelist is off, then deactivated entries and e-mail + password sign-ins without an entry are
  still rejected.
- Given the whitelist is off, when an admin switches it on, then the app first shows how many accounts and
  open reservations will be deleted and asks for confirmation.
- Given a confirmed switch-on, then in one transaction the open reservations of every account without an
  active entry are cancelled and offered to the waitlist (BR-018), the accounts are deleted like FR-PROF-004
  (past reservations anonymised), and each deletion is written to the audit log (FR-ADM-004).

**Notes / links:** BR-026, ADR-0016

### FR-WL-008 – Accounts not on the whitelist

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

The residents screen lists signed-up accounts that have no whitelist entry, so admins can see who joined
while the whitelist was off and add them to it.

**Acceptance criteria**

- Given accounts without an entry exist, then the residents screen shows them (name, e-mail) in a separate
  section with the number of accounts.
- Given an admin chooses "Add to whitelist" for such an account, then the new-entry dialog opens with the
  e-mail filled in.

**Notes / links:** FR-WL-007, ADR-0016
