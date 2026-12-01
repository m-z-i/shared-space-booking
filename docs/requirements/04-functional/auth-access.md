# FR-AUTH – Authentication & Access

### FR-AUTH-001 – Social login

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Users sign in with **Google**, **Facebook** or **Microsoft** (personal and work accounts) via
Supabase Auth OAuth.

**Acceptance criteria**

- Given the login page, when the user taps a provider button, then they are redirected to the
  provider and back into the app signed in.
- Given a provider that returns no e-mail address, then login is rejected with a localized message.

### FR-AUTH-002 – E-mail one-time code / magic link

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Users without a social account sign in with a one-time code / magic link sent to their e-mail.

**Acceptance criteria**

- Given a whitelisted e-mail, when the user requests a code, then an e-mail with a code and link is
  sent in the user's UI language and the code is valid for 10 minutes.
- Given a non-whitelisted e-mail, then the UI shows the same neutral message ("If this e-mail is
  registered you will receive a code") – no user enumeration – and **no e-mail is sent**.

### FR-AUTH-003 – Whitelist enforcement

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Only e-mails on the whitelist (FR-WL) with `active = true` can obtain a session or read/write any data.

**Acceptance criteria**

- Given a non-whitelisted Google account, when it completes OAuth, then no access token is issued
  (Custom Access Token hook rejects) and the user sees "Access is limited to residents".
- Given a signed-in user whose whitelist entry is deactivated, when they make any request, then RLS
  denies it and the app signs them out within one token refresh (≤ 1 h) – data access is denied
  immediately.
- E-mail comparison is case-insensitive and trimmed.

### FR-AUTH-004 – Session handling

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Sessions persist across app restarts (refresh token) so users rarely need to log in again.
A "Sign out" action is available in the profile. Signing out removes the device's push subscription.

### FR-AUTH-005 – Account linking

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Should   | v1      |

If the same e-mail signs in via different providers, it maps to the same user (Supabase automatic
identity linking for verified e-mails).

### FR-AUTH-006 – Legal pages for providers

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Approved | Must     | MVP     |

Publicly reachable pages: privacy policy, data-deletion instructions, imprint – required by Meta
(Facebook) and Microsoft app registration.
