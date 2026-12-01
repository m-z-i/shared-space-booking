# 13 – Glossary

| Term               | Definition                                                                |
| ------------------ | ------------------------------------------------------------------------- |
| Resource           | A reservable unit (device or space), see [03](03-resource-catalog.md).    |
| Exclusive resource | Only one reservation at a time (all except the gym space).                |
| Shared resource    | Up to _capacity_ concurrent reservations (gym space, capacity 5).         |
| Slot               | The time granularity of a resource (e.g. 30 min).                         |
| Reservation        | A person's booking of a resource for a period (`tstzrange`).              |
| Whitelist          | List of e-mail addresses allowed to use the app (`allowed_emails`).       |
| Check-in           | Confirming presence at the start of a reservation, verified by geofence.  |
| Geofence           | Circle (centre + radius) around the complex used for check-in.            |
| No-show            | Reservation requiring check-in that was not checked in within the window. |
| Outbox             | Queue table for e-mails/push messages sent by Edge Functions.             |
| RLS                | Postgres Row Level Security – per-row access policies.                    |
| RPC                | Remote procedure call: a Postgres function invoked via `supabase.rpc()`.  |
| PWA                | Progressive Web App – installable web app with a service worker.          |
| VAPID              | Key pair identifying the sender of Web Push messages.                     |
| ADR                | Architecture Decision Record.                                             |
