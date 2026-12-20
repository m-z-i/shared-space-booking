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
- Wants: add/remove residents in bulk, take a device out of service, see usage and check-in status.

## Permission matrix

| Capability                                                            | anonymous | tenant | admin |
| --------------------------------------------------------------------- | :-------: | :----: | :---: |
| View login, privacy policy, imprint                                   |     ✓     |   ✓    |   ✓   |
| View availability                                                     |           |   ✓    |   ✓   |
| Create / cancel own reservation                                       |           |   ✓    |   ✓   |
| Join / leave waitlist, accept / decline offers                        |           |   ✓    |   ✓   |
| Check in / check out own reservation                                  |           |   ✓    |   ✓   |
| See reservation owner's apartment code                                |           |   ✓    |   ✓   |
| See owner's name, phone, e-mail                                       |           |   ✓¹   |   ✓   |
| Manage own profile, visibility, language, notifications               |           |   ✓    |   ✓   |
| Set apartment codes                                                   |           |        |   ✓   |
| Create / edit / deactivate resources, opening hours, cleaning windows |           |        |   ✓   |
| Manage whitelist (add/remove/import, roles)                           |           |        |   ✓   |
| Cancel any reservation                                                |           |        |   ✓   |
| Transfer a removed user's reservations                                |           |        |   ✓   |
| Edit settings (booking rules)                                         |           |        |   ✓   |
| View audit log, statistics                                            |           |        |   ✓   |

¹ Only if the owner's profile is public (FR-PROF-005).
