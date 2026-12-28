# ADR-0016 – Switchable whitelist with purge on re-enable

- **Status:** Accepted
- **Date:** 2026-12-28
- **Amends:** ADR-0005, ADR-0014 (whitelist enforcement)

## Context

The whitelist has been the single gate to the app (ADR-0005, FR-AUTH-003). The owner wants an admin
switch: while the whitelist is off, anyone with a Google, Facebook or Microsoft account can sign in. When
it is switched on again, every account without an active whitelist entry is removed with its data
(FR-WL-007). Owner decisions (2026-12-28):

- Deactivated entries (`active = false`) stay blocked while the whitelist is off, so the list also works
  as a ban list.
- Switching it on deletes every account without an **active** entry, deactivated ones included.
- Users without an entry have no apartment code; nothing replaces it.
- Admins see accounts without an entry and can add them to the whitelist (FR-WL-008).
- E-mail + password stays whitelist-only, so the e-mail budget cannot be drained by sign-ups.

## Decision

- `settings.whitelist_enabled boolean not null default true` is the switch. Existing installations keep
  today's behaviour.
- Enforcement stays in Postgres:
  - `custom_access_token_hook`: an inactive entry is always rejected; no entry is rejected while the
    switch is on, and for e-mail based methods even while it is off. Without an entry the claim
    `app_role` is `tenant`.
  - `is_allowed()`: the active flag of the caller's entry; with no entry, true only while the switch is
    off and the caller still has a profile. `is_admin()` is unchanged: admins are always on the list.
  - `get_my_account()` returns a row for every allowed user; without an entry `apartment_code` is null
    and `role` is `tenant`.
  - `cleanup_orphan_users()` does nothing while the switch is off.
- Switching on (`false` → `true` in an `AFTER UPDATE` trigger on `settings`) runs
  `purge_non_whitelisted()` in the same transaction: running and future reservations of the affected
  users are cancelled (`cancel_reason = 'whitelist_enabled'`), their auth users are deleted (cascading
  to profile, push subscriptions, waitlist entries and pending notifications; past reservations keep
  no owner, as with FR-PROF-004), one `account_deleted` audit row per account is written, and the freed
  time is offered to the waitlist (BR-018).
- `whitelist_purge_preview()` (admins only) returns the number of accounts and open reservations that
  switching on would delete, so the admin confirms with real numbers.
- The `auth-send-email` hook is unchanged (whitelist-only), matching the e-mail decision above.

## Alternatives considered

- A client-side flag – not enforceable; the token hook and RLS would still decide.
- Purge by a nightly job – leaves non-residents with access for up to a day after switching on.
- Deactivating instead of deleting – keeps personal data of people who were never residents, against
  data minimisation (12-privacy-gdpr.md).

## Consequences

- While the switch is off, G-3 ("only residents") does not hold; this is the admins' explicit choice.
- Purged users get no "access removed" message: their notification rows are deleted with the account.
- Owners without an apartment code and with a private profile appear as "someone" in occupancy.
- New migration with pgTAP tests; no database reset needed.
