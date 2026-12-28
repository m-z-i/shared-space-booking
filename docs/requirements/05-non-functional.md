# 05 – Non-Functional Requirements

| ID            | Area            | Requirement                                                                                                                                            | Priority | Status   |
| ------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | -------- |
| NFR-PERF-001  | Performance     | Lighthouse (mobile) Performance ≥ 90 on the home and booking pages.                                                                                    | Should   | Approved |
| NFR-PERF-002  | Performance     | Initial JS bundle ≤ 250 KB gzip; route-level code splitting (admin is a separate chunk).                                                               | Should   | Approved |
| NFR-PERF-003  | Performance     | Booking confirmation round-trip ≤ 1.5 s at p95 on 4G.                                                                                                  | Should   | Approved |
| NFR-SEC-001   | Security        | OWASP ASVS 4.0 Level 1 controls; OWASP Top 10 reviewed for each feature.                                                                               | Must     | Approved |
| NFR-SEC-002   | Security        | Row Level Security enabled on **every** table in `public`; no table without policies. pgTAP tests prove deny-by-default.                               | Must     | Approved |
| NFR-SEC-003   | Security        | All business rules and authorisation enforced in the database (RLS + SECURITY DEFINER functions with fixed `search_path`), never only in the client.   | Must     | Approved |
| NFR-SEC-004   | Security        | Strict Content-Security-Policy, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (geolocation=self) via Cloudflare `_headers`.  | Must     | Approved |
| NFR-SEC-005   | Security        | The Supabase `service_role` key is used only in Edge Functions / CI secrets, never shipped to the browser.                                             | Must     | Approved |
| NFR-SEC-006   | Security        | Public repo: no secrets, no real e-mail addresses, no complex coordinates committed. Secret scanning + push protection enabled.                        | Must     | Approved |
| NFR-SEC-007   | Security        | Dependencies monitored (Dependabot), CodeQL on every PR, `npm audit` high/critical blocks release.                                                     | Must     | Approved |
| NFR-PRIV-001  | Privacy         | GDPR compliant: privacy policy, data minimisation, export & deletion (FR-PROF-004).                                                                    | Must     | Approved |
| NFR-PRIV-002  | Privacy         | Raw geolocation coordinates are never persisted or logged; only check result, rounded distance and accuracy.                                           | Must     | Approved |
| NFR-A11Y-001  | Accessibility   | WCAG 2.2 AA; Lighthouse Accessibility ≥ 95; axe checks in e2e tests; status never conveyed by colour alone.                                            | Must     | Approved |
| NFR-A11Y-002  | Accessibility   | Touch targets ≥ 44×44 px; full keyboard operation; visible focus; respects `prefers-reduced-motion`.                                                   | Must     | Approved |
| NFR-RESP-001  | Responsive      | Correct rendering from 320 px to 2560 px width; tested on Desktop Chrome, Pixel 7, iPhone 14 (WebKit), iPad.                                           | Must     | Approved |
| NFR-COMP-001  | Compatibility   | Last 2 versions of Chrome, Edge, Firefox, Safari; iOS Safari ≥ 16.4; Android Chrome ≥ 110.                                                             | Must     | Approved |
| NFR-I18N-001  | i18n            | hu, en, de, fr, es; ICU plurals; locale-aware date/time; all times in the complex timezone (`settings.timezone`, default Europe/Budapest, FR-ADM-003). | Must     | Approved |
| NFR-AVAIL-001 | Availability    | Best effort ≥ 99 % monthly (free tiers have no SLA); uptime monitored by UptimeRobot.                                                                  | Should   | Approved |
| NFR-AVAIL-002 | Availability    | Maintenance mode: build-time `VITE_MAINTENANCE_MODE=true` blocks all but the legal pages; `_UNTIL` shows the end ([08](08-architecture-hosting.md)).   | Should   | Approved |
| NFR-BAK-001   | Backup          | Daily encrypted logical backup; RPO ≤ 24 h, RTO ≤ 4 h; quarterly restore drill (see [11](11-backup-dr.md)).                                            | Must     | Approved |
| NFR-COST-001  | Cost            | Monthly hosting cost = 0 at expected load (≤ 150 reservations/day with 2 e-mails each, ≤ 300/day push-first).                                          | Must     | Approved |
| NFR-COST-002  | Cost            | Push is the only reminder channel (no e-mail reminders; calendar export instead); daily e-mail budget guard (FR-NOTIF-007).                            | Must     | Approved |
| NFR-COST-003  | Cost            | Scheduled jobs run inside Postgres (pg_cron) and invoke Edge Functions only when there is work to do.                                                  | Should   | Approved |
| NFR-MAINT-001 | Maintainability | TypeScript strict; ESLint + Prettier clean; unit test coverage ≥ 80 % for `src/lib` and `src/features/*/model`.                                        | Must     | Approved |
| NFR-MAINT-002 | Maintainability | Database types generated from the schema (`npm run db:types`); CI fails on drift.                                                                      | Must     | Approved |
| NFR-MAINT-003 | Maintainability | Every FR has at least one automated test referencing its ID (`npm run trace`).                                                                         | Should   | Approved |
| NFR-OBS-001   | Observability   | Front-end errors reported to Sentry (free plan) without PII; Edge Function logs in Supabase.                                                           | Should   | Proposed |
| NFR-RET-001   | Retention       | Reservations older than 12 months are anonymised: the link to the user and any free text are removed; audit log retained 12 months.                    | Should   | Approved |
