# 07 – Data Model (conceptual)

Physical schema: `supabase/migrations/`. Generated TypeScript types: `src/lib/database.types.ts`.

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1"
    ALLOWED_EMAILS ||--o| PROFILES : "email"
    PROFILES ||--o{ RESERVATIONS : books
    PROFILES ||--o{ PUSH_SUBSCRIPTIONS : has
    PROFILES ||--o{ NOTIFICATION_OUTBOX : receives
    RESOURCES ||--o{ RESERVATIONS : "is booked in"
    RESOURCES ||--o{ RESOURCE_OPENING_HOURS : "open during"
    RESOURCES ||--o{ MAINTENANCE_WINDOWS : "blocked by"
    RESOURCES ||--o{ RESOURCE_CLEANING_WINDOWS : "cleaned during"
    RESOURCES ||--o{ WAITLIST_ENTRIES : "queued for"
    PROFILES ||--o{ WAITLIST_ENTRIES : joins

    ALLOWED_EMAILS {
        citext email PK
        text apartment_code
        text label
        app_role role
        boolean active
        text note
    }
    PROFILES {
        uuid id PK
        citext email
        text full_name
        text phone
        boolean profile_public
        text locale
        text theme
        boolean notify_push
        boolean notify_email_confirmation
        int reminder_minutes
    }
    RESOURCES {
        uuid id PK
        text key UK
        resource_category category
        booking_mode booking_mode
        int capacity "null = unlimited"
        jsonb name
        jsonb description
        int min_minutes
        int max_minutes
        int advance_days
        int lead_minutes
        text season_start "MM-DD, null = all year"
        text season_end "MM-DD, null = all year"
        boolean allow_parallel_booking "BR-013 pairwise (BBQ + relax room)"
        boolean overlaps_any "BR-013 overlaps any resource (pool)"
        boolean active
        int sort_order
    }
    RESOURCE_OPENING_HOURS {
        uuid resource_id PK
        smallint iso_weekday PK
        time opens_at
        time closes_at
    }
    MAINTENANCE_WINDOWS {
        uuid id PK
        uuid resource_id FK
        tstzrange period
        text reason
    }
    RESERVATIONS {
        uuid id PK
        uuid resource_id FK
        uuid user_id FK
        tstzrange period
        boolean exclusive
        int party_size
        reservation_status status
        timestamptz checked_in_at
        timestamptz ended_at
        text cancel_reason
    }
    RESOURCE_CLEANING_WINDOWS {
        uuid id PK
        uuid resource_id FK
        smallint iso_weekday
        time starts_at
        time ends_at
    }
    WAITLIST_ENTRIES {
        uuid id PK
        bigint queue_no "FIFO position"
        uuid resource_id FK
        uuid user_id FK
        tstzrange period
        boolean exclusive
        int party_size
        waitlist_status status
        timestamptz offered_at
        timestamptz offer_expires_at
        timestamptz responded_at
        text decline_reason "SSBnn of a failed accept"
        uuid reservation_id FK
        timestamptz created_at
    }
    PUSH_SUBSCRIPTIONS {
        uuid id PK
        uuid user_id FK
        text endpoint UK
        text p256dh
        text auth
    }
    NOTIFICATION_OUTBOX {
        bigint id PK
        uuid user_id FK
        notification_channel channel
        text template
        jsonb payload
        timestamptz send_after
        outbox_status status
        text dedupe_key UK
    }
    SETTINGS {
        boolean id PK
        text timezone
        int max_future_bookings
        int max_per_resource_per_day
        int time_step_minutes
        int waitlist_offer_minutes
        int email_daily_budget
        boolean email_password_enabled "default false"
        boolean whitelist_enabled "default true"
    }
    AUDIT_LOG {
        bigint id PK
        uuid actor_id
        text action
        text entity
        text entity_id
        jsonb before
        jsonb after
        timestamptz created_at
    }
```

## Key design points

- **Double-booking prevention** (ADR-0006, refined by ADR-0012): `reservations` has an exclusion constraint
  `EXCLUDE USING gist (resource_id WITH =, period WITH &&) WHERE (exclusive AND status IN ('booked','checked_in'))`.
  `exclusive` is true for `exclusive` resources and for sauna bookings made as exclusive. Shared
  capacity (gym, shared sauna use) and the exclusive-vs-shared check of `exclusive_or_shared`
  resources are guarded by `create_reservation()`, which locks the resource row and checks that
  the sum of `party_size` never exceeds `capacity` at any moment of the period. `capacity` null
  (pool) skips the check.
- **Flexible times:** periods are free `tstzrange` values on `settings.time_step_minutes` (5) boundaries;
  there are no slot tables or slot lengths.
- **Cleaning windows** are recurring weekly per resource and block bookings like maintenance windows.
- **Own overlapping bookings (BR-013):** two own reservations may overlap only if both resources have
  `allow_parallel_booking` (BBQ + relax room) or at least one has `overlaps_any` (pool).
- **Waitlist:** `waitlist_entries` are written only through SECURITY DEFINER RPCs (`join_waitlist`,
  `leave_waitlist`, `accept_waitlist_offer`, `decline_waitlist_offer`). Cancelling, ending early or moving
  a reservation runs offer matching in `queue_no` order; open offers hold their period during matching so
  a place is never offered twice. A pg_cron job (`process_waitlist`, every minute) expires offers after
  `waitlist_offer_minutes`, offers the next entry and deletes entries whose requested start has passed.
  A failed accept is stored as `declined` with the rule's code in `decline_reason`. Tenants read only their own entries.
- **Owner visibility:** other users' profile data is never readable through table RLS; reservation
  owners are exposed via the SECURITY DEFINER RPC `get_occupancy()`, which returns only `apartment_code` for private
  profiles (FR-PROF-005) and all details to admins. `apartment_code` lives on `allowed_emails`
  so admins can set it before the first sign-in.
- **Independent of the sign-in method:** app tables reference only `auth.users.id` and the whitelisted
  e-mail, never the provider. Supabase Auth keeps password hashes in its own `auth` schema; app tables
  never store passwords. `settings.email_password_enabled` switches e-mail + password on (ADR-0014).
- **Token hook:** `custom_access_token_hook` issues a token only to active whitelisted e-mails whose address
  is confirmed, and rejects e-mail based methods (`password`, `otp`, `recovery`, …) while
  `email_password_enabled` is off; `oauth` and `token_refresh` are unaffected (FR-AUTH-003, FR-AUTH-007).
  The sign-in page reads only that switch through `email_password_enabled()` (callable by `anon`).
- **Whitelist switch:** while `settings.whitelist_enabled` is off, the hook and `is_allowed()` also accept
  social-login accounts without an entry; inactive entries stay blocked. Switching it on runs
  `purge_non_whitelisted()` in the same transaction; `whitelist_purge_preview()` counts what it deletes
  (FR-WL-007, ADR-0016).
- **Own account:** `get_my_account()` returns the caller's profile with the admin-managed `apartment_code` and
  `role`, and no row when the caller is not allowed; the app then signs out (FR-AUTH-003). Without an entry
  (whitelist off) `apartment_code` is null and `role` is `tenant`.
- **All writes to `reservations` go through SECURITY DEFINER functions** (`create_reservation`, `quick_start`,
  `extend_reservation`, `modify_reservation`, `cancel_reservation`, `check_in`, `check_out`, `accept_waitlist_offer`);
  tenants have no direct INSERT/UPDATE privilege. Every rule check is shared in the internal
  `assert_booking_rules()`; every write locks the resource row before the reservation row.
- **Translations** of resource names/descriptions are stored as `jsonb` keyed by locale (`{"hu": "...", "en": "..."}`).
- **`settings`** is a singleton row (`id boolean primary key default true check (id)`).
- **Check-in** is optional and records only whether/when the user checked in; no location or
  geofence data is collected. Reservations are not automatically released for missing check-in.
- **Booking limits** are settings/resource data editable by admins, not hard-coded ceilings.
- **Time** is stored as `timestamptz`; business rules are evaluated in `settings.timezone`.
