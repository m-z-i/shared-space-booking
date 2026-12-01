# 02 – Roles & Personas

## Roles

| Role        | Description                                                             |
| ----------- | ----------------------------------------------------------------------- |
| `tenant`    | Resident with a whitelisted e-mail. Books and manages own reservations. |
| `admin`     | Resident or building manager. Everything a tenant can + administration. |
| _anonymous_ | Not signed in. Sees only the login page, privacy policy and imprint.    |

Roles are stored on the whitelist entry (`allowed_emails.role`) so an admin can promote/demote a
user before they ever sign in. Reservations and quotas are tracked **per person (e-mail)**.

## Personas

### Anna – busy tenant (primary)

- 34, uses an Android phone, books the treadmill before work 2–3× a week.
- Wants: quick booking, reminder, no need to remember passwords.

### Gábor – occasional tenant

- 61, uses an iPhone, books the sauna and BBQ at weekends, prefers Hungarian.
- Wants: large, clear UI, e-mail confirmation, easy cancellation.

### Eszter – administrator

- Member of the residents' committee, uses a laptop.
- Wants: add/remove residents in bulk, take a device out of service, see usage and no-shows.

## Permission matrix

| Capability                                  | anonymous | tenant | admin |
| ------------------------------------------- | :-------: | :----: | :---: |
| View login, privacy policy, imprint         |     ✓     |   ✓    |   ✓   |
| View availability                           |           |   ✓    |   ✓   |
| Create / cancel own reservation             |           |   ✓    |   ✓   |
| Check in / check out own reservation        |           |   ✓    |   ✓   |
| See who booked a slot (display name only)   |           |   ✓¹   |   ✓   |
| Manage own profile, language, notifications |           |   ✓    |   ✓   |
| Create / edit / deactivate resources        |           |        |   ✓   |
| Manage whitelist (add/remove/import, roles) |           |        |   ✓   |
| Cancel any reservation                      |           |        |   ✓   |
| Edit settings (geofence, rules)             |           |        |   ✓   |
| View audit log, statistics                  |           |        |   ✓   |

¹ Configurable, see [OQ-005](14-open-questions.md).
