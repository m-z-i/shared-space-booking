---
description: 'Implement a feature end-to-end from requirement IDs: plan, migration, RPC, UI, i18n, tests, docs.'
argument-hint: 'Requirement IDs, e.g. FR-BOOK-002 FR-BOOK-004'
agent: implementer
---

Implement the feature for requirement(s): **${input:requirements:FR-XXX-NNN}**.

1. Read [AGENTS.md](../../AGENTS.md), the requirement(s) in [docs/requirements](../../docs/requirements/README.md),
   related business rules and ADRs. List any ambiguity and stop to ask if it changes behaviour.
2. Write a short plan (todo list) covering: migration/RPC/RLS, Edge Function, UI slice under
   `src/features/`, i18n keys (5 locales), tests (pgTAP, Vitest, Playwright) – each tagged with the requirement ID.
3. Implement test-first, smallest vertical slice first.
4. Run `npm run check`; if DB changed, also `npm run db:reset`, `npm run test:db`, `npm run db:types`
   (report clearly if Docker is unavailable).
5. Update requirement status to `Implemented` only when tests cover all acceptance criteria.
6. Summarise changes, commands run with results, and follow-ups.
