# 15 – Roadmap

## Milestone 0 – Foundation (this repository state)

- Requirements, ADRs, AI agent harness, project skeleton, CI, backup workflow.
- Database schema with RLS, booking functions and pgTAP tests.

## Milestone 1 – MVP

- FR-AUTH-001, 003, 004, 006, 007 – login, whitelist enforcement, optional e-mail + password
- FR-WL-001…006 – whitelist admin
- FR-RES-001…004, 006 – resource admin, maintenance and cleaning windows
- FR-BOOK-001…004, 006, 008 – availability, flexible booking with guests, cancellation, calendar export, waitlist
- FR-CHK-002, 004 – optional check-in and user-initiated early end
- FR-NOTIF-001…008 – push + e-mail with budget guard, waitlist offers
- FR-ADM-001…004 – dashboard, reservations, settings, audit
- FR-PROF-001…005 – profile (apartment code, visibility), 5 languages, theme, GDPR
- FR-PWA-001…004 – install, offline, update, push handling
- Screens as in the confirmed sample pages (`docs/mockups/`, [10](10-ui-ux-guidelines.md))

## Milestone 2 – v1

- FR-AUTH-005 account linking, FR-BOOK-005 modify, FR-BOOK-007 quick rebook
- FR-ADM-005 statistics, FR-ADM-006 penalty management, FR-RES-005 images

## Later

- Door/lock integration, guest passes, payments (out of scope today)
