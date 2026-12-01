---
description: 'Security review of current changes or a path: OWASP Top 10, RLS, secrets, privacy.'
argument-hint: "Optional path or 'staged changes'"
agent: reviewer
---

Perform a focused **security review** of ${input:scope:the current uncommitted changes (git diff)}.

Check in particular:

- RLS enabled + correct policies on every table; deny-by-default; admin-only operations enforced in DB.
- `SECURITY DEFINER` functions: `set search_path = ''`, authorisation checks, input validation, revoked from `anon`.
- Injection (SQL via dynamic `execute`, XSS via `dangerouslySetInnerHTML`, header injection in e-mails).
- Broken access control in RPCs (acting on other users' reservations).
- Secrets, real e-mails, coordinates, dumps or `.env` files in the diff.
- Raw geolocation persisted or logged; PII in logs/push payloads.
- CSP / security headers in `public/_headers` not weakened; CORS restricted.
- Dependency risks (`npm audit --omit=dev`).

Output a findings table (severity · location · issue · fix) and a verdict.
