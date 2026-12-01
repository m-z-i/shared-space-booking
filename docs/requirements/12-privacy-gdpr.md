# 12 – Privacy & GDPR

The complex's residents' association (or its operator) is the **data controller**; the providers
below are processors. A privacy policy page is published in the app (FR-AUTH-006).

## Data inventory

| Data                                                                 | Purpose                     | Legal basis                                  | Location                                             | Retention                             |
| -------------------------------------------------------------------- | --------------------------- | -------------------------------------------- | ---------------------------------------------------- | ------------------------------------- |
| E-mail, whitelist label, role                                        | Access control              | Legitimate interest (residents-only service) | Supabase (EU region)                                 | Until removed from whitelist          |
| Display name, language, preferences                                  | Service operation           | Contract / consent                           | Supabase                                             | Until account deletion                |
| OAuth identity (provider, provider user id)                          | Authentication              | Contract                                     | Supabase Auth                                        | Until account deletion                |
| Reservations                                                         | Service operation, fair use | Legitimate interest                          | Supabase                                             | 12 months, then archived (anonymised) |
| Check-in result (inside/outside, rounded distance, accuracy, method) | No-show handling            | Legitimate interest                          | Supabase                                             | With reservation                      |
| **Raw GPS coordinates**                                              | Geofence check              | Consent (browser permission)                 | **Processed in-memory only, never stored or logged** | 0                                     |
| Push subscription endpoint + keys                                    | Push notifications          | Consent                                      | Supabase                                             | Until unsubscribed/expired            |
| Audit log                                                            | Security, accountability    | Legitimate interest                          | Supabase                                             | 12 months                             |
| Error reports (no PII)                                               | Reliability                 | Legitimate interest                          | Sentry                                               | 30 days                               |
| Backups                                                              | Disaster recovery           | Legitimate interest                          | Cloudflare R2 (encrypted)                            | ≤ 12 months                           |

## Processors

Supabase (EU – Frankfurt region), Cloudflare, Brevo (EU), Google/Meta/Microsoft (only as identity
providers chosen by the user), browser push services (Google, Apple, Mozilla – receive encrypted
payloads only), Sentry (EU region).

## Data subject rights

- Access & portability: profile → "Download my data" (JSON).
- Erasure: profile → "Delete my account" (FR-PROF-004); admins can also delete.
- Rectification: profile / admin.
- Objection to location use: deny browser permission → manual check-in.

## Push payload privacy

Push payloads contain only a notification type and reservation id; texts are localized in the
service worker or kept generic so that push services do not see personal details.
