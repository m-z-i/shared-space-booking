# FR-PROF – Profile & Internationalisation

### FR-PROF-001 – Profile

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Users can view and edit their profile and sign out. Profile data:

| Field          | Set by | Required                     | Notes                                                                                    |
| -------------- | ------ | ---------------------------- | ---------------------------------------------------------------------------------------- |
| Apartment code | admin  | tenants; optional for admins | `<building_letter><floor><apartment_no>`, e.g. `E23` (FR-WL-001); read-only for the user |
| Full name      | user   | yes                          | Must be entered at first sign-in before using the app                                    |
| E-mail address | login  | yes                          | Whitelisted identity; read-only                                                          |
| Phone number   | user   | no                           |                                                                                          |
| Visibility     | user   | yes                          | public / private, default **private** (FR-PROF-005)                                      |

Users also choose language and theme and manage notification preferences (FR-NOTIF-006).

### FR-PROF-002 – Languages

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

UI available in **Hungarian (default), English, German, French, Spanish**. Initial language is
detected from the browser, falling back to Hungarian; the user's choice is stored in the profile and
used for e-mails and push texts. Dates, times and numbers use the locale's format; times are always
shown in the complex timezone (`settings.timezone`, default Europe/Budapest).

**Acceptance criteria**

- No hard-coded user-visible strings in components (lint rule / `npm run i18n:check`).
- Every key exists in all 5 locale files; CI fails on missing keys.

### FR-PROF-003 – Theme

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

Light, dark and "system" themes.

### FR-PROF-004 – Data export & account deletion

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Users can download their data (JSON) and request deletion of their account (GDPR, see
[12-privacy-gdpr.md](../12-privacy-gdpr.md)). Deletion removes profile, push subscriptions and
anonymises past reservations.

### FR-PROF-005 – Profile visibility

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Users set their profile to **public** or **private** (default private). Other tenants see the
owner of a reservation (FR-BOOK-001) as follows; admins always see all details.

| Viewer       | Private profile | Public profile                           |
| ------------ | --------------- | ---------------------------------------- |
| Other tenant | Apartment code  | Apartment code, full name, phone, e-mail |
| Admin        | All details     | All details                              |

**Acceptance criteria**

- Given a private profile, when another tenant views its reservation, then only the apartment code
  is returned by the API (not merely hidden in the UI).
- Given the user switches to private, then other tenants no longer receive their name, phone or
  e-mail, also for existing reservations.
- Given an admin, then full details are shown regardless of the setting.
