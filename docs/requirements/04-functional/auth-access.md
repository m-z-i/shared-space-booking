# FR-AUTH – Authentication & Access

### FR-AUTH-001 – Social login

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Users sign in with **Google**, **Facebook** or **Microsoft** (personal and work accounts) via Supabase
Auth OAuth. These are always available. E-mail + password is an optional addition (FR-AUTH-007).

**Acceptance criteria**

- Given the login page, when the user taps a provider button, then they are redirected to the
  provider and back into the app signed in.
- Given a provider that returns no e-mail address, then login is rejected with a localized message.

### FR-AUTH-002 – E-mail one-time code / magic link (Deprecated)

| Status     | Priority          | Release |
| ---------- | ----------------- | ------- |
| Deprecated | Won't (this time) | –       |

Signing in with an e-mailed code or link is not supported. Codes are used only to confirm an address when
registering or resetting a password (FR-AUTH-007).

### FR-AUTH-003 – Whitelist enforcement

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Only e-mails on the whitelist (FR-WL) with `active = true` can obtain a session or read/write any data.
While admins switch the whitelist off (FR-WL-007), social-login accounts without an entry are allowed too;
deactivated entries stay blocked and e-mail + password stays whitelist-only (BR-026).

**Acceptance criteria**

- Given a non-whitelisted Google account, when it completes OAuth, then no access token is issued
  (Custom Access Token hook rejects) and the user sees "Access is limited to residents".
- Given a signed-in user whose whitelist entry is deactivated, when they make any request, then RLS
  denies it and the app signs them out within one token refresh (≤ 1 h) – data access is denied
  immediately.
- E-mail comparison is case-insensitive and trimmed.
- Given the whitelist is switched off, when a Google account without an entry completes OAuth, then a token
  with role `tenant` is issued and the user can book; a deactivated entry or an e-mail based sign-in
  without an entry is still rejected.

### FR-AUTH-004 – Session handling

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Sessions persist across app restarts (refresh token) so users rarely need to log in again.
A "Sign out" action is available in the profile. Signing out removes the device's push subscription.

### FR-AUTH-005 – Account linking

| Status   | Priority | Release |
| -------- | -------- | ------- |
| Proposed | Should   | v1      |

If the same e-mail signs in via different providers, it maps to the same user (Supabase automatic
identity linking for verified e-mails).

### FR-AUTH-006 – Legal pages for providers

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Publicly reachable pages: privacy policy, data-deletion instructions, imprint – required by Meta
(Facebook) and Microsoft app registration. The data controller's name can be configured per language
(`VITE_CONTROLLER_NAME_<LANG>`, falling back to `VITE_CONTROLLER_NAME`).

### FR-AUTH-008 – Terms of use

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Should   | MVP     |

A public terms-of-use page explains who may use the app and the rules for booking fairly, in all
five languages. The text is a draft derived from the booking rules; the residents' association
approves the wording before go-live (OQ-024).

**Acceptance criteria**

- Given anyone, when they open `/terms`, then the terms are shown without signing in.
- The page is linked from the footer of the sign-in and registration screens and from the profile.
- No acceptance step is required (owner decision 2026-12-27).

**Notes / links:** FR-AUTH-006, OQ-007, OQ-024.

### FR-AUTH-007 – E-mail + password (optional)

| Status      | Priority | Release |
| ----------- | -------- | ------- |
| Implemented | Must     | MVP     |

Residents without a suitable provider account can register with e-mail and password. The feature is
**disabled by default**; an admin can enable or disable it in the settings (FR-ADM-003).

Registration and "forgot password" use the same steps: enter e-mail → enter the 6-digit confirmation code
→ choose a password. Afterwards the user signs in with e-mail and password. The code is valid for 15
minutes; passwords have at least 10 characters, without required symbols.

**Acceptance criteria**

- Given the feature is disabled, then the sign-in page shows only the providers, no codes are sent and a
  direct call to the Auth API yields no session.
- Given an admin enables it, then the sign-in page offers e-mail + password, registration and "forgot
  password" without a deployment; the change is written to the audit log (FR-ADM-004).
- Given an admin disables it, then new e-mail sign-ins are blocked at once, while residents already signed
  in with a password stay signed in.
- Given any e-mail address, when a code is requested, then the response is the same whether or not the
  address is whitelisted or registered; only whitelisted addresses receive an e-mail.
- Given a wrong or expired code, then no password can be set and a new code can be requested.
- Given a wrong e-mail or password, then one common message is shown that does not say which is wrong.
- Given a resident who used a provider before, when they register with the same e-mail, then they keep the
  same account and reservations.

**Notes / links:** ADR-0014, FR-AUTH-003, FR-NOTIF-007, OQ-017
