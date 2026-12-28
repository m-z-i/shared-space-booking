# 15 – Roadmap

## Milestone 0 – Foundation (this repository state)

- Requirements, ADRs, AI agent harness, project skeleton, CI, backup workflow.
- Database schema with RLS, booking functions and pgTAP tests.

## Milestone 1 – MVP (implemented)

- FR-AUTH-001, 003, 004, 006, 007 – login, whitelist enforcement, optional e-mail + password
- FR-WL-001…008 – whitelist admin, whitelist switch
- FR-RES-001…004, 006 – resource admin, maintenance and cleaning windows
- FR-BOOK-001…010 – availability, flexible booking with guests, cancellation, modify, calendar export, quick rebook, waitlist, quick start, extension
- FR-CHK-002, 004 – optional check-in and user-initiated early end
- FR-NOTIF-001…008 – push + e-mail with budget guard, waitlist offers
- FR-ADM-001…004 – dashboard, reservations, settings, audit
- FR-PROF-001…005 – profile (apartment code, visibility), 5 languages, theme, GDPR
- FR-PWA-001…005 – install, offline, update, push handling, install popup on phones
- Screens as in the confirmed sample pages (`docs/mockups/`, [10](10-ui-ux-guidelines.md))

## Milestone 2 – v1

- FR-AUTH-005 account linking
- FR-ADM-005 statistics, FR-RES-005 images

## Later

- Door/lock integration, guest passes, payments (out of scope today)
