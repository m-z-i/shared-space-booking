# ADR-0005 – Authentication & whitelist enforcement

- **Status:** Superseded by ADR-0010
- **Date:** 2026-11-30

## Context

Only residents (whitelisted e-mails) may use the app. Login via Google, Facebook, Microsoft and
e-mail OTP. Supabase Free does **not** provide the _Before User Created_ hook; it provides
_Custom Access Token_ and _Send Email_ hooks.

## Decision

Defence in depth:

1. **Custom Access Token hook** (`public.custom_access_token_hook`): when a token is issued, look up
   the e-mail in `allowed_emails`. If missing/inactive → return an error (no session). Otherwise add
   `app_role` (`tenant`/`admin`) to the JWT claims.
2. **RLS on every table** using `public.is_allowed()` / `public.is_admin()`, which re-check
   `allowed_emails` on each request – revocation is effective immediately, not only at token refresh.
3. **E-mail OTP**: to avoid user enumeration the client always calls `signInWithOtp` (no
   pre-check endpoint). The _Send Email_ hook (Edge Function `auth-send-email`) silently drops
   e-mails to non-whitelisted addresses and sends allowed ones through Brevo in the user's language.
4. Auth users created by non-whitelisted OAuth sign-ins never get a token; a nightly job deletes
   such orphan `auth.users` rows older than 24 h.

Providers: Google, Facebook, Azure (Microsoft, `common` tenant), e-mail OTP. Apple excluded (paid).

## Consequences

- The whitelist is the single gate; admins manage it in the app (FR-WL).
- Meta/Microsoft app registrations need public privacy-policy and data-deletion URLs (FR-AUTH-006).
- Tests: pgTAP verifies the hook rejects non-whitelisted e-mails and RLS denies deactivated users.
