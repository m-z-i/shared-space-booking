# 12 – Privacy & GDPR

The complex's residents' association is the **data controller**; the providers
below are processors. A privacy policy page is published in the app (FR-AUTH-006).

## Data inventory

| Data                                               | Purpose                                                      | Legal basis                                  | Location                  | Retention                           |
| -------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------- | ------------------------- | ----------------------------------- |
| E-mail, whitelist label, role, apartment code      | Access control, identifying the apartment at reservations    | Legitimate interest (residents-only service) | Supabase (EU region)      | Until removed from whitelist        |
| Accounts without a whitelist entry (whitelist off) | Service operation for people who joined while it was off     | Contract                                     | Supabase                  | Until the whitelist is switched on  |
| Full name, phone (optional), language, preferences | Service operation                                            | Contract / consent                           | Supabase                  | Until account deletion              |
| Profile visibility (public/private)                | Controls sharing of name, phone, e-mail with other residents | Consent (public = opt-in; default private)   | Supabase                  | Until account deletion              |
| OAuth identity (provider, provider user id)        | Authentication                                               | Contract                                     | Supabase Auth             | Until account deletion              |
| Password hash (only with e-mail + password)        | Authentication                                               | Contract                                     | Supabase Auth             | Until account deletion              |
| Reservations                                       | Service operation, fair use                                  | Legitimate interest                          | Supabase                  | 12 months, then anonymised          |
| Waitlist entries                                   | Fair allocation of freed capacity                            | Contract                                     | Supabase                  | Until requested start, then deleted |
| Check-in status and timestamp                      | Show reservation occupancy                                   | Contract                                     | Supabase                  | With reservation                    |
| Push subscription endpoint + keys                  | Push notifications                                           | Consent                                      | Supabase                  | Until unsubscribed/expired          |
| Audit log                                          | Security, accountability                                     | Legitimate interest                          | Supabase                  | 12 months                           |
| Error reports (no PII)                             | Reliability                                                  | Legitimate interest                          | Sentry                    | 30 days                             |
| Backups                                            | Disaster recovery                                            | Legitimate interest                          | Cloudflare R2 (encrypted) | ≤ 12 months                         |

## Processors

Supabase (EU – Frankfurt region), Cloudflare, Brevo (EU), Google/Meta/Microsoft (only as identity
providers chosen by the user), browser push services (Google, Apple, Mozilla – receive encrypted
payloads only), Sentry (EU region).

## Data subject rights

- Access & portability: profile → "Download my data" (JSON).
- Erasure: profile → "Delete my account" (FR-PROF-004); admins can also delete.
- Rectification: profile / admin.
- Check-in is optional and does not request or process location.
- Other residents see only the apartment code of a reservation owner unless the owner made their
  profile public (FR-PROF-005); admins see all details.
- Calendar exports (`.ics`, Google Calendar link) contain only the user's own reservation and no
  other residents' data.

## Push payload privacy

Push payloads contain only a notification type and reservation id; texts are localized in the
service worker or kept generic so that push services do not see personal details.
