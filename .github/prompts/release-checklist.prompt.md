---
description: 'Pre-release checklist: quality gates, migrations, docs, backups, secrets.'
agent: reviewer
---

Run the release checklist for the current `main` state and report each item as ✅/❌/⚠️:

1. Run `npm run check` and `npm run build` separately; both succeed and bundle size is within
   NFR-PERF-002. Dependencies must already be installed; do not modify them during review.
2. CI on `main` is green (lint, unit, db, e2e, CodeQL).
3. New migrations since the last release tag are listed; each has pgTAP tests; none edits an older migration.
4. `src/lib/database.types.ts` matches the schema (CI drift check passed).
5. All five locales complete (`npm run i18n:check`).
6. Requirements touched since last tag have status `Implemented` and tests (`npm run trace`).
7. No secrets/PII in the diff since the last tag (`git diff <last-tag>..HEAD`).
8. Last nightly backup succeeded (check the `backup` workflow run).
9. Release notes drafted from Conventional Commit messages.

Do not deploy or push anything; the owner triggers the production workflow.
