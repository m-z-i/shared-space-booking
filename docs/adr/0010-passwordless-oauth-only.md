# ADR-0010 – Passwordless OAuth-only sign-in

- **Status:** Superseded by ADR-0014
- **Date:** 2026-12-18
- **Supersedes:** ADR-0005

## Context

Residents need passwordless sign-in, and access must remain restricted to whitelisted e-mail
addresses (FR-AUTH-001, FR-AUTH-003). The owner decided not to offer e-mail login.

## Decision

- Support passwordless OAuth sign-in through Google, Facebook and Microsoft only (FR-AUTH-001).
- Do not offer e-mail OTP, magic-link or password-based e-mail authentication (FR-AUTH-002 is
  deprecated).
- Continue using the e-mail returned by the OAuth provider for whitelist enforcement. E-mail
  remains available for transactional notifications; that does not make it an authentication
  provider.
- Retain the custom access-token hook and RLS whitelist checks.

## Alternatives considered

- E-mail OTP or magic-link – rejected; the owner chose not to offer e-mail login.
- Password-based e-mail login – rejected; authentication remains passwordless.

## Consequences

- Supabase Auth configuration and the login UI expose only the three OAuth providers.
- E-mail sending remains available for service notifications, but not authentication codes.
- Tests and setup documentation must not assume an e-mail login flow.
