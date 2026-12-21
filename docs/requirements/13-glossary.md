# 13 – Glossary

| Term                     | Definition                                                                                                       |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Resource                 | A reservable unit (device or space), see [03](03-resource-catalog.md).                                           |
| Exclusive resource       | One reservation at a time occupies the whole resource (devices, relax room, BBQ; sauna when booked exclusively). |
| Shared resource          | Concurrent reservations up to _capacity_ places (gym 5, sauna 4 when booked shared, pool unlimited).             |
| Party size               | Places a shared booking occupies: 1 + guests (BR-017).                                                           |
| Time step                | Granularity of flexible start/end times (5 min, BR-015); replaces "slot".                                        |
| Cleaning window          | Recurring weekly period when staff clean a resource; not bookable (BR-016).                                      |
| Waitlist                 | FIFO queue for a taken period of a limited-capacity resource (FR-BOOK-008).                                      |
| Waitlist offer           | Time-limited invitation to accept or decline a freed period (BR-018).                                            |
| Apartment code           | `<building_letter><floor><apartment_no>`, e.g. `E23`; set by admins.                                             |
| Public / private profile | Whether other residents see name, phone and e-mail, or only the apartment code (FR-PROF-005).                    |
| Reservation              | A person's booking of a resource for a period (`tstzrange`).                                                     |
| Quick start              | Booking that starts now and ends after a chosen duration (FR-BOOK-009, BR-021).                                  |
| Extension                | Moving the end of one's own reservation later by a chosen duration (FR-BOOK-010, BR-023).                        |
| Whitelist                | List of e-mail addresses allowed to use the app (`allowed_emails`).                                              |
| Check-in                 | Optional user action that marks an active reservation as checked in.                                             |
| Outbox                   | Queue table for e-mails/push messages sent by Edge Functions.                                                    |
| RLS                      | Postgres Row Level Security – per-row access policies.                                                           |
| RPC                      | Remote procedure call: a Postgres function invoked via `supabase.rpc()`.                                         |
| PWA                      | Progressive Web App – installable web app with a service worker.                                                 |
| VAPID                    | Key pair identifying the sender of Web Push messages.                                                            |
| ADR                      | Architecture Decision Record.                                                                                    |
