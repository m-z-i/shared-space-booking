# FR-PROF – Profile & Internationalisation

### FR-PROF-001 – Profile

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Users can view their e-mail, set a display name (shown to others if OQ-005 allows), choose language
and theme, manage notification preferences (FR-NOTIF-006) and sign out.

### FR-PROF-002 – Languages

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

UI available in **Hungarian (default), English, German, French, Spanish**. Initial language is
detected from the browser, falling back to Hungarian; the user's choice is stored in the profile and
used for e-mails and push texts. Dates, times and numbers use the locale's format; times are always
shown in the complex timezone (Europe/Budapest).

**Acceptance criteria**

- No hard-coded user-visible strings in components (lint rule / `npm run i18n:check`).
- Every key exists in all 5 locale files; CI fails on missing keys.

### FR-PROF-003 – Theme

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Should   | MVP     |

Light, dark and "system" themes.

### FR-PROF-004 – Data export & account deletion

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Users can download their data (JSON) and request deletion of their account (GDPR, see
[12-privacy-gdpr.md](../12-privacy-gdpr.md)). Deletion removes profile, push subscriptions and
anonymises past reservations.
