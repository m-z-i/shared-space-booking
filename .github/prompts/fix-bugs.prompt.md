---
description: 'Collect bug reports interactively one at a time, then fix them on a branch, open a PR and fix CI until green.'
agent: agent
---

Fix a batch of bugs reported by the owner. Read [AGENTS.md](../../AGENTS.md) first; its non-negotiable
rules and definition of done apply to every fix.

## Phase 1 – Collect bugs (interactive, one at a time)

1. Ask: "Describe bug #1 (or type `done` to finish)." Wait for the answer. Do not write code yet.
2. For each description, make sure you understand:
   - where it happens (route/screen, role, device or viewport, language, light/dark theme),
   - steps to reproduce, what happens and what should happen instead,
   - the related requirement or business-rule ID. Look it up in [docs/requirements](../../docs/requirements/README.md)
     and propose the ID; ask only if you cannot tell.

   Read the relevant code to check your understanding. Ask short follow-up questions **only** for points
   that are unclear or that change the fix, a few at a time. If the expected behaviour contradicts a
   requirement, business rule or ADR, point out the conflict and ask how to resolve it. Do not decide it
   yourself and do not invent business-rule values.

3. Repeat the bug back as a short summary (title, steps, expected vs. actual, requirement ID, likely
   cause/area). Ask the owner to confirm or correct it.
4. Ask: "Describe bug #N (or type `done` to finish)." Repeat steps 2–4 until the owner types `done`
   (any capitalisation). Never treat anything else as the end of collection.
5. When the owner types `done`, show the numbered list of confirmed bugs. If the list is empty, stop.

## Phase 2 – Store the list

1. Start from an up-to-date `main` with a clean working tree (`git status`). If there are uncommitted
   changes, stop and ask. Then `git switch main`, `git pull --ff-only`.
2. Create a branch `<git user.name>/bugfix-<short-kebab-summary>` (e.g. `mzi/bugfix-booking-ui`).
3. Write the confirmed list to `docs/bugs/<YYYY-MM-DD>-<short-kebab-summary>.md`: one section per bug
   with title, requirement ID, steps, expected, actual, area and a `Status: open` line. Commit it as
   `docs(bugs): record bug list [<IDs>]`. This file is the source of truth if the session is
   interrupted or its context is summarised. Re-read it before each fix.

## Phase 3 – Implement

For each bug, in order:

1. Reproduce it with a failing test first, if possible (Vitest/Testing Library, pgTAP for DB rules,
   Playwright for flows). Test names carry the requirement ID, e.g. `it('[FR-BOOK-002] …', …)`.
2. Fix the root cause with the smallest change that does it. Follow the matching domain skill
   (`booking-rules-engine`, `supabase-rls-migration`, `i18n-translation`, `geofence-checkin`,
   `pwa-push-notifications`, `playwright-responsive-e2e`). Every UI text goes into all 5 locales.
3. Run the focused tests, then set the bug's status in the bug file to `fixed`.
4. Commit each bug separately: `fix(<scope>): <summary> [<ID>]` (Conventional Commits).

After all bugs: run `npm run check`. If the DB changed, also run `npm run test:db:lite`, plus
`npm run db:reset`, `npm run test:db` and `npm run db:types` when Docker is available. Say clearly
which suites did not run.

## Phase 4 – Pull request

1. `git push -u origin <branch>` (never force-push).
2. `gh pr create --base main` with a Conventional Commit title and a body that lists each bug
   (title, requirement ID, root cause, fix, tests), links the bug file, and states the commands run
   with their results.

## Phase 5 – Get CI green

1. Watch the checks: `gh pr checks <pr> --watch`.
2. If a check fails, read its log (`gh run view <run-id> --log-failed`), find the root cause, fix it,
   run the matching local check, commit (`fix(ci): …` or the matching scope) and push. Then watch again.
3. Repeat until all required checks pass. Stop and ask the owner after **5** unsuccessful fix
   rounds, when the same failure comes back, or when a failure needs secrets, infrastructure or a
   change on the remote (rule 10). Never skip hooks, disable tests or weaken checks to get green.
4. Never merge the PR; the owner merges it.

## Report

Finish with: PR link, final check status, a table of bugs (ID · requirement · status · commit), the
commands run with results, and any follow-ups or open questions.
