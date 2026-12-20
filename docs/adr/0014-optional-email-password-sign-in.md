# ADR-0014 – OAuth sign-in plus optional e-mail + password

- **Status:** Accepted
- **Date:** 2026-12-20
- **Supersedes:** ADR-0010

## Context

Some residents may have no Google, Facebook or Microsoft account, or may not want to use one
(FR-AUTH-001). The owner wants e-mail + password built in from launch but **disabled by default**, with
an admin switch (FR-AUTH-007). One-time codes or links as a way to sign in stay rejected (FR-AUTH-002).
Access remains restricted to whitelisted e-mails (FR-AUTH-003).

## Decision

- Keep OAuth through Google, Facebook and Microsoft; it is always available.
- Add e-mail + password with Supabase Auth. Registration and "forgot password" share one flow: e-mail →
  6-digit code (`signInWithOtp` / `verifyOtp`) → choose password (`updateUser`). The code only proves
  ownership of the address, so no password exists for an unconfirmed address.
- `settings.email_password_enabled` (default `false`) is the switch. The Supabase e-mail provider stays
  enabled; the switch is enforced on the server:
  - `custom_access_token_hook` rejects every e-mail based `authentication_method` (`password`, `otp`,
    `magiclink`, `email/signup`, `recovery`) while it is off. `oauth` and `token_refresh` are unaffected.
  - The `auth-send-email` hook sends no codes while it is off.
- The access-token hook also rejects users whose `auth.users.email_confirmed_at` is null.
- The sign-in page reads the switch through an RPC callable by `anon` that returns only this boolean.
- Whitelist enforcement (hook + RLS) stays as it is. Responses never reveal whether an address is
  whitelisted or registered.

## Alternatives considered

- OAuth only (ADR-0010) – excludes residents without such an account.
- E-mail code or link for every sign-in – rejected by the owner; every sign-in would depend on e-mail.
- Hiding the form only in the UI – not enforceable; the Auth API stays reachable.

## Consequences

- Codes and resets count towards the e-mail budget (FR-NOTIF-007). Reliable delivery needs an
  authenticated sender domain, so the switch should stay off until the domain is set up (OQ-012).
- Supabase's leaked-password check needs a paid plan and is not used; a minimum length applies instead.
- New migration (setting, hook, RPC) with pgTAP tests for switch on/off, unconfirmed and non-whitelisted
  users.
