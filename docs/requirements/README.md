# Requirements – Shared-Space Booking PWA

Living requirements set for a free-to-host Progressive Web App that lets the tenants of a
200-apartment complex reserve shared spaces and fitness devices (a self-hosted alternative to
reservio.com).

## Document map

| #   | Document                                             | Content                                          |
| --- | ---------------------------------------------------- | ------------------------------------------------ |
| 01  | [Vision & scope](01-vision-scope.md)                 | Goals, non-goals, success metrics                |
| 02  | [Roles & personas](02-roles-personas.md)             | Tenant, admin; permission matrix                 |
| 03  | [Resource catalog](03-resource-catalog.md)           | The 9 reservable units and their attributes      |
| 04  | [Functional requirements](04-functional/)            | FR-\* per area, with acceptance criteria         |
| 05  | [Non-functional requirements](05-non-functional.md)  | NFR-\* (security, a11y, performance, cost, …)    |
| 06  | [Business rules](06-business-rules.md)               | BR-\* booking rules (proposed defaults)          |
| 07  | [Data model](07-data-model.md)                       | Conceptual ERD                                   |
| 08  | [Architecture & hosting](08-architecture-hosting.md) | Components, providers, free-tier capacity        |
| 09  | [Notification matrix](09-notification-matrix.md)     | Event × channel                                  |
| 10  | [UI/UX guidelines](10-ui-ux-guidelines.md)           | Design principles, tokens, layout (TBD by owner) |
| 11  | [Backup & disaster recovery](11-backup-dr.md)        | Backup schedule, restore runbook                 |
| 12  | [Privacy & GDPR](12-privacy-gdpr.md)                 | Data inventory, retention, location data         |
| 13  | [Glossary](13-glossary.md)                           | Shared vocabulary                                |
| 14  | [Open questions](14-open-questions.md)               | Decisions pending from the owner                 |
| 15  | [Roadmap](15-roadmap.md)                             | MVP / v1 / later                                 |

Architecture decisions are recorded separately in [../adr/](../adr/).
Templates for extending this set live in [../templates/](../templates/).

## ID scheme

| Prefix           | Meaning                      | Example       |
| ---------------- | ---------------------------- | ------------- |
| `FR-<AREA>-NNN`  | Functional requirement       | `FR-BOOK-003` |
| `NFR-<AREA>-NNN` | Non-functional requirement   | `NFR-SEC-002` |
| `BR-NNN`         | Business rule                | `BR-010`      |
| `ADR-NNNN`       | Architecture decision record | `ADR-0006`    |
| `OQ-NNN`         | Open question                | `OQ-004`      |

Areas: `AUTH` (authentication & access), `WL` (whitelist), `RES` (resource administration),
`BOOK` (booking), `CHK` (check-in/check-out), `NOTIF` (notifications), `ADM` (administration),
`PROF` (profile & i18n), `PWA` (installability/offline).

Rules:

- IDs are **never reused or renumbered**. Deprecated items keep their ID with status `Deprecated`.
- New items get the next free number in their area.
- Code, tests and pull requests reference IDs (e.g. test name `[FR-BOOK-003] rejects overlapping booking`).
  `npm run trace` reports which requirements have tests.

## Status values

| Status        | Meaning                                            |
| ------------- | -------------------------------------------------- |
| `Draft`       | Being written, not yet reviewed                    |
| `Proposed`    | Suggested default, **awaiting owner confirmation** |
| `Approved`    | Confirmed by the owner, ready for implementation   |
| `Implemented` | Implemented and covered by tests                   |
| `Deprecated`  | No longer valid (kept for traceability)            |

## Priority (MoSCoW)

`Must` · `Should` · `Could` · `Won't (this time)`

## How to extend

1. Copy [../templates/requirement-template.md](../templates/requirement-template.md) into the matching file.
2. Assign the next free ID, set status `Draft`, write Given/When/Then acceptance criteria.
3. If the requirement implies an architectural choice, add an ADR (template in `../templates/`).
4. Add unresolved points to [14-open-questions.md](14-open-questions.md).
5. In VS Code use the `/add-requirement` prompt or the **requirements-analyst** agent to do this for you.
