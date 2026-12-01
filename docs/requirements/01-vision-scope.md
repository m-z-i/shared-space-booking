# 01 – Vision & Scope

## Problem

Tenants of a 200-apartment complex share a small set of amenities (fitness devices, a gym room,
relax room, sauna and a garden BBQ). Without a booking system usage conflicts, unfair
monopolisation and no-shows are common. Commercial tools (e.g. reservio.com) cost money, are not
tailored to a closed residential community and do not restrict access to residents.

## Vision

A free, installable, multilingual web app where every resident can see availability and reserve an
amenity in a few taps, with fair-use rules enforced automatically, and where a small group of
administrators can manage amenities and who may use the app.

## Goals

| ID  | Goal                                                    | Measure                                                 |
| --- | ------------------------------------------------------- | ------------------------------------------------------- |
| G-1 | Make a reservation in ≤ 3 taps from the home screen     | Usability test, median time < 30 s                      |
| G-2 | Zero double bookings                                    | Enforced at DB level; 0 incidents                       |
| G-3 | Only residents (whitelisted e-mails) can access         | 0 non-whitelisted sessions                              |
| G-4 | Reduce no-shows through reminders and location check-in | No-show rate < 10 % after 3 months                      |
| G-5 | Operate at zero hosting cost                            | Monthly bill = 0 (see [08](08-architecture-hosting.md)) |
| G-6 | Works on any phone, tablet or desktop                   | Playwright matrix + Lighthouse PWA pass                 |

## Expected load

- ~200 apartments, estimated 300–500 user accounts.
- **25–30 reservations/day on average**; free-tier capacity analysis supports ~150/day (2 e-mails per
  reservation) or ~300/day with push-first reminders – more than the physical maximum of the
  amenities (~180–270/day). See [08](08-architecture-hosting.md#free-tier-capacity).

## In scope

- Reservation of the 9 units in the [resource catalog](03-resource-catalog.md).
- Social login (Google, Facebook, Microsoft) and e-mail one-time code, restricted to a whitelist.
- Administration: resources, whitelist, reservations, settings.
- Push and e-mail notifications.
- Location-based check-in / check-out with automatic release of no-shows.
- 5 UI languages: Hungarian (default), English, German, French, Spanish.
- Regular encrypted database backups.

## Out of scope (for now)

- Payments / fees.
- Native iOS/Android apps (PWA only).
- Apple Sign-In (requires a paid Apple developer account).
- Guest (non-resident) accounts.
- Door/lock integration (IoT).
- Custom domain (optional, not free).

## Constraints

- **Cost:** all providers must have a free tier sufficient for the expected load (NFR-COST-001).
- **Repository is public:** no secrets, no personal data in the repo (NFR-SEC-006).
- **Platform:** a PWA cannot track location in the background; location checks happen only while the
  app is open (ADR-0007).
