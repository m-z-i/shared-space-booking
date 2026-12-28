# ADR-0001 – Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

The project is developed largely by AI agents with human review. Decisions must be explicit and
discoverable so agents do not re-litigate or silently contradict them.

## Decision

Use lightweight ADRs (Michael Nygard format) in `docs/adr/NNNN-title.md`, created from
`docs/templates/adr-template.md`. ADRs are immutable once accepted; changes are made by a new ADR
that supersedes the old one.

## Consequences

- Agents must read relevant ADRs before proposing architecture changes (see `AGENTS.md`).
- The **architect** agent writes ADRs; the **reviewer** agent flags code that contradicts an ADR.

## Index

| ADR                                                      | Title                                                           | Status     |
| -------------------------------------------------------- | --------------------------------------------------------------- | ---------- |
| [0001](0001-record-architecture-decisions.md)            | Record architecture decisions                                   | Accepted   |
| [0002](0002-frontend-react-vite-pwa.md)                  | Frontend: React + Vite SPA PWA                                  | Accepted   |
| [0003](0003-backend-supabase.md)                         | Backend: Supabase                                               | Accepted   |
| [0004](0004-hosting-cloudflare-pages.md)                 | Hosting: Cloudflare Pages                                       | Accepted   |
| [0005](0005-auth-and-whitelist.md)                       | Authentication & whitelist enforcement                          | Superseded |
| [0006](0006-booking-concurrency-in-database.md)          | Booking rules & concurrency in the database                     | Accepted   |
| [0007](0007-foreground-geofence-checkin.md)              | Foreground-only geofence check-in                               | Superseded |
| [0008](0008-backups-github-actions-r2.md)                | Backups via GitHub Actions to R2                                | Accepted   |
| [0009](0009-notifications-outbox.md)                     | Notifications via outbox, push-first                            | Superseded |
| [0010](0010-passwordless-oauth-only.md)                  | Passwordless OAuth-only sign-in                                 | Superseded |
| [0011](0011-optional-checkin-no-geofence.md)             | Optional check-in without geofencing                            | Accepted   |
| [0012](0012-flexible-times-party-size-waitlist.md)       | Flexible times, party-size capacity and waitlist offers         | Proposed   |
| [0013](0013-notifications-outbox-push-only-reminders.md) | Notifications via outbox, push-only reminders                   | Superseded |
| [0015](0015-reminder-email-fallback-and-reserve.md)      | Reminder and check-in e-mail fallback with a critical reserve   | Superseded |
| [0014](0014-optional-email-password-sign-in.md)          | OAuth sign-in plus optional e-mail + password                   | Accepted   |
| [0016](0016-switchable-whitelist.md)                     | Switchable whitelist with purge on re-enable                    | Accepted   |
| [0017](0017-instant-notification-dispatch.md)            | Instant notification dispatch, debounced calendar update e-mail | Accepted   |
