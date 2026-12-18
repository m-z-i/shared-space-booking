# Production setup: all external services

Manual, owner-only steps to run the finished app for residents. To publish only the skeleton first,
use [manual-deployment.md](manual-deployment.md). Agents must not perform these steps
(AGENTS.md rule 10); never commit any value marked _secret_ below.

> **Do not treat service setup as app readiness.** The repository is currently a foundation, not a
> resident-ready product: required feature screens and flows are still being built. Finish the
> application and legal pages, resolve the open product decisions below, and pass the project
> quality checks before using production data.

## 0. Before you start

| Item                                                    | Why                                                                                                                                       |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Password manager entry "Shared Space Booking"           | Store every secret listed in [§ 14](#14-secrets-register) there, one entry per environment (dev / prod).                                  |
| Shared admin mailbox (e.g. `booking-admin@<domain>`)    | Owner of all service accounts, so access survives a change of administrator. Enable 2FA on every account.                                 |
| Decide OQ-007 (data controller) and OQ-012 (domain)     | Legal pages and Meta/Microsoft registrations need the controller's name; Brevo needs a domain you control ([§ 6](#6-brevo-e-mail)).       |
| App features: legal pages (FR-AUTH-006)                 | Meta and Microsoft require public privacy-policy and data-deletion URLs. Not built yet – register Google first, Meta/Microsoft once live. |
| Local tools: Node ≥ 22, `npx supabase`, `age`, `winget` | `winget install FiloSottile.age` on Windows. Supabase CLI runs via `npx supabase` from the repository.                                    |

Order matters: each step uses values produced by earlier steps.

### Resolve product decisions before accepting residents

The proposed values in these open questions are not approved production settings. The owner should
confirm or decide them before configuring the corresponding feature; do not silently assume the
proposals are final.

| Open question   | Decision to confirm                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------- |
| OQ-001–003, 005 | Device/gym capacity; booking durations and opening hours; guest/party-size rules; booking privacy. |
| OQ-007          | Legal data controller and the privacy policy, imprint, and data-deletion content/URLs.             |
| OQ-009–010      | Sauna lead time and BBQ hours/season.                                                              |
| OQ-011          | Final app name, logo, colours, and layout.                                                         |
| OQ-012          | Whether to use the free `pages.dev` hostname or a custom domain.                                   |

Also resolve the data-retention discrepancy before go-live: the privacy/backup requirements describe
12-month reservation archiving/anonymisation, while the current `apply_retention()` migration deletes
reservations older than 12 months. Confirm the policy and align implementation and published legal
text; external-service setup does not resolve this.

| Step | Service                                  | Cost                                   |
| ---: | ---------------------------------------- | -------------------------------------- |
|    1 | Domain (optional, recommended)           | ~€10/year (OQ-012)                     |
|    2 | Supabase dev + prod projects             | Free                                   |
|    3 | GitHub environments + migrations         | Free (public repo)                     |
|    4 | Supabase data and Vault                  | Free                                   |
|    5 | Web Push keys                            | Free                                   |
|    6 | Brevo e-mail                             | Free (300/day)                         |
|    7 | Edge Functions                           | Free                                   |
|    8 | Supabase Auth settings and hooks         | Free                                   |
|    9 | OAuth: Google, Facebook, Microsoft       | Free                                   |
|   10 | Cloudflare Pages production              | Free                                   |
|   11 | Cloudflare R2 + `age` backups            | Free tier; R2 activation asks for card |
|   12 | GitHub repository hardening              | Free                                   |
|   13 | Monitoring: UptimeRobot (+ Sentry later) | Free                                   |

Placeholders: `<ref>` = Supabase project reference, `<app>` = production URL without trailing slash
(e.g. `https://shared-space-booking.pages.dev` or `https://booking.<domain>`).

## 1. Domain (optional, recommended)

Without your own domain, Brevo cannot authenticate the sender and notification e-mails will
often land in spam or be rejected. Google, Facebook and Microsoft login and push work without it.

1. Cloudflare dashboard → **Domain Registration → Register Domains**; buy the domain (at-cost price).
   A domain bought elsewhere can instead be added via **Add a domain** and its name servers changed.
2. Decide the app hostname now, e.g. `booking.<domain>`; it becomes `<app>` everywhere below.

## 2. Supabase dev and production projects

The free plan allows 2 active projects, one for **dev/previews** and one for **prod**. If the dev
project has not already been created, create it first using the same settings below. Keep its
credentials separate from production throughout this guide.

For each project, in [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**:

1. Create `ssb-dev` first, then `ssb-prod`; choose **Central EU (Frankfurt)** for both and generate
   a unique strong database password for each → store both as _secrets_.
2. **Project Settings → API Keys**: record the Project URL `https://<ref>.supabase.co` and
   **publishable** (or legacy `anon`) key. Treat the **secret** / `service_role` key as _secret_
   (Supabase injects the latter into Edge Functions; never put it in Cloudflare or the browser).
3. **Connect → Session pooler**: copy that project's connection string
   (`postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`),
   URL-encode the password if needed → that environment's `SUPABASE_DB_URL` (_secret_).
4. **Database → Settings**: enable **Enforce SSL**. Keep the dev and production Project URLs, keys,
   pooler strings, and passwords clearly labelled; do not interchange them.

## 3. GitHub environments and migrations

GitHub → repository **Settings → Environments**:

| Environment   | Protection                                               | Secrets                                                                                                                                                               |
| ------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dev`         | Deployment branches: `main`                              | `SUPABASE_DB_URL` (dev)                                                                                                                                               |
| `prod`        | Required reviewer: owner; deployment branches: `main`    | `SUPABASE_DB_URL` (prod)                                                                                                                                              |
| `prod-backup` | Deployment branches: `main` (no reviewer – runs nightly) | `SUPABASE_DB_URL` (prod), `AGE_RECIPIENT`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` – added in [§ 11](#11-backups-cloudflare-r2--age) |

Apply the schema: **Actions → migrate → Run workflow** → branch `main`, target `prod` → approve the
deployment. Check that _Dry run_ lists the migrations and _Apply migrations_ succeeds.
For dev, the workflow applies migrations automatically when migration files are merged to `main`;
to initialize a newly created dev project immediately, run the same workflow manually with target
`dev`. Both projects must have their own `SUPABASE_DB_URL` secret in their matching GitHub environment.
Never run `seed.sql` against prod: it contains fake users.

## 4. Supabase data and Vault (prod SQL editor)

Run in **SQL Editor** of the **prod** project. Generate the cron secret locally first:
`node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` → `CRON_SECRET` (_secret_).

```sql
-- Edge Function dispatcher (ADR-0013) – values are not stored in git
select vault.create_secret('https://<ref>.supabase.co/functions/v1/dispatch-notifications', 'dispatch_url');
select vault.create_secret('<CRON_SECRET>', 'cron_secret');

-- First administrator (FR-WL-005) – your real address, typed here only
insert into public.allowed_emails (email, role) values ('<owner e-mail>', 'admin');

```

- **Resources:** until the admin resource screens exist, copy only the _Resources_ and _Opening hours_
  blocks of [seed.sql](../supabase/seed.sql) into the prod SQL editor, after confirming the values
  in OQ-002 and other related open questions. Do this only once. Do not copy the _Settings_,
  _Whitelist_ or _Local password users_ blocks.
- **Dev test data:** add only the approved resources/opening hours to dev as needed, and add your
  test/admin address to dev's `allowed_emails`. Keep dev test accounts and all production accounts
  separate. Do not run `seed.sql` against prod.
- **Check jobs:** `select jobname, schedule from cron.job;` → 4 jobs
  (`reservation-lifecycle`, `dispatch-notifications`, `cleanup-orphan-users`, `retention`).
- Repeat the Vault step in the **dev** project with dev values (different `CRON_SECRET`).

## 5. Web Push (VAPID) keys

Run once per environment (dev and prod use different keys):

```powershell
npx web-push generate-vapid-keys
```

| Value       | Goes to                                                                            |
| ----------- | ---------------------------------------------------------------------------------- |
| Public key  | Cloudflare `VITE_VAPID_PUBLIC_KEY` **and** Supabase Edge secret `VAPID_PUBLIC_KEY` |
| Private key | Supabase Edge secret `VAPID_PRIVATE_KEY` only (_secret_)                           |
| Subject     | Edge secret `VAPID_SUBJECT=mailto:<admin mailbox>`                                 |

Do not regenerate prod keys later: existing push subscriptions would stop working.

## 6. Brevo (e-mail)

1. Sign up at [brevo.com](https://www.brevo.com/) with the admin mailbox; complete the company profile
   (Brevo may review the account before sending is enabled).
2. **Senders, Domains & Dedicated IPs → Domains → Add a domain** → enter `<domain>` → add the shown
   records (Brevo code, DKIM, DMARC) in Cloudflare DNS → **Authenticate**.
3. **Senders → Add a sender**: e.g. `noreply@<domain>`, name "Shared Space Booking"
   → `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`.
4. **SMTP & API → API Keys → Generate a new API key** (`ssb-prod`) → `BREVO_API_KEY` (_secret_).
5. **Security → Authorised IPs**: keep IP blocking **off** for this key; Edge Functions have changing IPs.

Use a separate key for dev. Supabase's built-in SMTP is not needed: the Send Email hook sends through Brevo.

## 7. Edge Functions (secrets and deploy)

From the repository root on your machine (an agent session must not run these):

1. Create a distinct file **outside the repository** for each project, e.g.
   `%USERPROFILE%\ssb-prod-functions.env` and `%USERPROFILE%\ssb-dev-functions.env`, from
   [supabase/functions/.env.example](../supabase/functions/.env.example). Fill each with that
   environment's values:

   | Variable                                                 | Value                                                                                 |
   | -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
   | `APP_URL`                                                | That environment's app URL                                                            |
   | `CRON_SECRET`                                            | same value as Vault `cron_secret` ([§ 4](#4-supabase-data-and-vault-prod-sql-editor)) |
   | `BREVO_API_KEY`, `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`   | [§ 6](#6-brevo-e-mail)                                                                |
   | `VAPID_SUBJECT`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | [§ 5](#5-web-push-vapid-keys)                                                         |
   | `SEND_EMAIL_HOOK_SECRET`                                 | leave empty now; set in [§ 8](#8-supabase-auth-settings-and-hooks)                    |

   `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are provided by Supabase automatically.

2. Deploy to **each** project (both functions authenticate with their own secret, so JWT
   verification is off). Run the following command set once with the prod ref/file and again with
   the dev ref/file:

   ```powershell
   npx supabase login
   npx supabase secrets set --project-ref <ref> --env-file "$env:USERPROFILE\ssb-prod-functions.env"
   npx supabase functions deploy auth-send-email --project-ref <ref> --no-verify-jwt
   npx supabase functions deploy dispatch-notifications --project-ref <ref> --no-verify-jwt
   ```

3. Dashboard → **Edge Functions**: both functions are listed in each project. Delete local env files
   afterwards or keep them only in an encrypted location.

## 8. Supabase Auth settings and hooks

In the **prod** project (repeat for dev with dev URLs):

| Dashboard location                                  | Setting                                                                                                                                                                        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Authentication → URL Configuration                  | Prod: **Site URL** production `<app>`, redirect `<app>/`. Dev: **Site URL** the chosen preview alias, allow its redirect URL(s) and `http://localhost:5173/`.                  |
| Authentication → Sign In / Providers → User Signups | **Allow new users to sign up: on** (the whitelist hook is the gate, ADR-0005); **anonymous sign-ins: off**                                                                     |
| Authentication → Sign In / Providers → Email        | Enabled; OTP length 6; OTP expiry 600 s (matches local config)                                                                                                                 |
| Authentication → Hooks → Customize Access Token     | Type **Postgres**, schema `public`, function `custom_access_token_hook` → enable                                                                                               |
| Authentication → Hooks → Send Email                 | Configure type **HTTPS** and URL `https://<ref>.supabase.co/functions/v1/auth-send-email`; generate its secret but do not enable until it has been stored in the Edge Function |

Copy the generated Send Email secret (`v1,whsec_…`) and set it in the matching project:

```powershell
npx supabase secrets set --project-ref <ref> SEND_EMAIL_HOOK_SECRET="v1,whsec_..."
```

After the secret is saved, enable the Send Email hook. This avoids turning on a hook that cannot yet
verify Supabase's signed requests.

Leave automatic identity linking on (FR-AUTH-005: same e-mail across providers = same user).

## 9. OAuth providers

All three use the same callback: **`https://<ref>.supabase.co/auth/v1/callback`**. Register one app
per environment (dev and prod) or add both callback URLs to one app. Paste each client ID and
_secret_ into **Supabase → Authentication → Sign In / Providers → \<provider\>** and enable it.

### 9.1 Google

1. [console.cloud.google.com](https://console.cloud.google.com/) → new project `ssb-prod`.
2. **Google Auth Platform → Branding**: app name, support e-mail, logo (optional), app home page
   `<app>`, privacy policy URL (once FR-AUTH-006 exists), **Authorized domains**: `supabase.co` and
   your app domain (`<project>.pages.dev` or `<domain>`).
3. **Audience**: User type **External** → **Publish app** (moves from _Testing_ to _In production_;
   only `openid`, `email`, `profile` are used, so no sensitive-scope verification is needed).
4. **Clients → Create client** → _Web application_: Authorized JavaScript origins `<app>`;
   Authorized redirect URIs: the Supabase callback. Copy **Client ID** and **Client secret** to Supabase → Google.

### 9.2 Facebook (Meta)

Requires the public privacy-policy and data-deletion pages (FR-AUTH-006).

1. [developers.facebook.com](https://developers.facebook.com/) → register as developer → **Create app**
   → use case **Authenticate and request data from users with Facebook Login**.
2. **Use cases → Facebook Login → Customize**: add the **email** permission (`public_profile` is default).
   **Settings → Valid OAuth Redirect URIs**: the Supabase callback.
3. **App settings → Basic**: App domains (`<app>` host), privacy policy URL, **User data deletion →
   Data deletion instructions URL**, category, icon, contact e-mail.
4. Copy **App ID** and **App secret** to Supabase → Facebook.
5. Switch **App mode** to **Live** (Meta may ask for business verification). In _Development_ mode only
   app testers can sign in.

### 9.3 Microsoft (Entra ID)

Requires a Microsoft Entra tenant (a free Azure account creates one; Azure may ask for a card for
identity verification; app registrations themselves are free).

1. [entra.microsoft.com](https://entra.microsoft.com/) → **App registrations → New registration**:
   name `Shared Space Booking`; supported account types **Accounts in any organizational directory
   and personal Microsoft accounts**; Redirect URI platform **Web** = the Supabase callback.
2. **Certificates & secrets → New client secret** (max. 24 months) → copy the **Value** (_secret_)
   immediately. Add a calendar reminder 1 month before expiry.
3. **Token configuration → Add optional claim → ID** → `email` (and `xms_edov` if listed, which lets
   Supabase trust the e-mail domain).
4. **Branding & properties**: home page `<app>`, privacy statement URL (FR-AUTH-006), terms URL if any.
5. Supabase → **Azure**: Application (client) ID, client secret value, **Azure Tenant URL** empty
   (defaults to `common`, ADR-0005).

## 10. Cloudflare Pages production

Pages project → **Settings → Variables and Secrets** (build-time; redeploy after any change):

| Variable                 | Production                                               | Preview                      |
| ------------------------ | -------------------------------------------------------- | ---------------------------- |
| `NODE_VERSION`           | `24`                                                     | `24`                         |
| `VITE_SUPABASE_URL`      | prod Project URL                                         | dev Project URL              |
| `VITE_SUPABASE_ANON_KEY` | prod publishable / `anon` key                            | dev publishable / `anon` key |
| `VITE_VAPID_PUBLIC_KEY`  | prod VAPID public key                                    | dev VAPID public key         |
| `VITE_SENTRY_DSN`        | only after Sentry is integrated ([§ 13](#13-monitoring)) | –                            |

Then **Deployments → latest production → Retry deployment**.

- **Custom domain:** **Custom domains → Set up a custom domain** → `booking.<domain>`; Cloudflare
  creates the DNS record when the domain is on Cloudflare. After it is active, update `<app>` in
  Supabase URL configuration, `APP_URL` Edge secret, Google origins and Meta app domains.
- **Preview protection:** **Settings → General → Enable access policy** so preview URLs (dev data)
  are visible only to the team.
- Security headers come from [public/\_headers](../public/_headers); verify them at
  [securityheaders.com](https://securityheaders.com/).

## 11. Backups (Cloudflare R2 + age)

1. **Key pair** (on your machine, never in the repository):

   ```powershell
   age-keygen -o ssb-backup-key.txt   # prints "Public key: age1..."
   ```

   Public key → GitHub secret `AGE_RECIPIENT`. Store `ssb-backup-key.txt` in the password manager
   **and** on an offline medium, then delete the local copy. Without it backups cannot be restored.

2. **R2:** Cloudflare dashboard → **R2 Object Storage** → activate (free tier; billing details
   required) → **Create bucket** `ssb-backups`, location hint **Eastern Europe (EEUR)** or Western
   Europe. Do **not** choose the _EU jurisdiction_ option: it uses a different endpoint than
   [backup.yml](../.github/workflows/backup.yml).
3. **R2 → Manage API tokens → Create API token**: permission **Object Read & Write**, scope only
   `ssb-backups` → copy **Access Key ID** and **Secret Access Key** (_secret_, shown once).
   Account ID is shown on the R2 overview page.
4. Add the six `prod-backup` secrets ([§ 3](#3-github-environments-and-migrations)); `R2_BUCKET=ssb-backups`.
5. **Actions → backup → Run workflow**. Check the run succeeds and `daily/<timestamp>/` contains three
   `.sql.age` files. Then perform a restore drill per [11-backup-dr.md](requirements/11-backup-dr.md).

## 12. GitHub repository hardening

| Location                                          | Setting                                                                                                                                                                                                                                                               |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Settings → Advanced Security                      | Secret scanning + **push protection**, Dependabot alerts + security updates, CodeQL (workflow exists)                                                                                                                                                                 |
| Settings → Rules → Rulesets → New (branch `main`) | Require pull request; require the CI checks `lint · types · unit · i18n · db-lite · build`, `database (pgTAP + type drift)`, `edge functions (deno check + lint)`, `e2e (desktop, Android, iPhone, iPad)`, and `lighthouse budgets`; block force pushes and deletions |
| Settings → Actions → General                      | Workflow permissions: **Read repository contents**; do not allow Actions to approve pull requests                                                                                                                                                                     |
| Settings → Collaborators                          | Only maintainers who need write access; 2FA required                                                                                                                                                                                                                  |

## 13. Monitoring

**UptimeRobot** ([uptimerobot.com](https://uptimerobot.com/), free):

| Monitor         | Type / URL                                                                         | Purpose                                                                           |
| --------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| App             | HTTP(s) `<app>/`, every 5 min                                                      | Site availability                                                                 |
| Supabase (prod) | HTTP(s) `https://<ref>.supabase.co/auth/v1/health?apikey=<publishable key>`, 5 min | Backend availability; regular API traffic helps prevent the 7-day free-tier pause |

Check the Supabase monitor returns HTTP 200; alert contact = admin mailbox.

**Sentry** – the frontend has the `VITE_SENTRY_DSN` setting but no Sentry SDK yet. When it is added:
create an organization in the **EU (Germany)** data region at [sentry.io](https://sentry.io/), a
React project, copy the DSN to the Cloudflare production variable, and keep PII sending disabled
([12-privacy-gdpr.md](requirements/12-privacy-gdpr.md)).

## 14. Secrets register

| Secret                                     | Created in        | Stored in                                                        |
| ------------------------------------------ | ----------------- | ---------------------------------------------------------------- |
| DB password / `SUPABASE_DB_URL`            | Supabase          | GitHub `dev` (dev DB), `prod` and `prod-backup` (prod DB)        |
| `service_role` / secret API key            | Supabase          | Supabase only (auto-injected into functions)                     |
| `CRON_SECRET`                              | local command     | Each project's Supabase Vault `cron_secret` + Edge secret        |
| `SEND_EMAIL_HOOK_SECRET`                   | Supabase Hooks    | Matching project's Edge secret                                   |
| `BREVO_API_KEY`                            | Brevo             | Edge secret in each project (separate dev/prod keys recommended) |
| `VAPID_PRIVATE_KEY`                        | local command     | Matching project's Edge secret (different keys per project)      |
| Google / Facebook / Microsoft secrets      | provider consoles | Matching Supabase Auth provider settings (per-project values)    |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Cloudflare R2     | GitHub `prod-backup`                                             |
| `age` private key                          | local command     | Password manager + offline medium **only**                       |

Public (safe in Cloudflare build variables): Supabase URL, publishable/`anon` key, VAPID public key, Sentry DSN.

## 15. Go-live verification

Use a private browser window on a phone and a desktop. The current repository is a foundation, so
these checks become applicable only after the referenced UI and feature flows have been implemented:

- [ ] Resolve the open decisions above and finish all required app flows; run `npm run check` and
      `npm run build`, then require all CI checks listed in § 12 to pass before production release.
- [ ] `<app>` loads over HTTPS; refreshing `/login` still shows the app; headers check is green.
- [ ] Google, Facebook and Microsoft sign-in work with a whitelisted address.
- [ ] A **non-whitelisted** account gets the "residents only" error and no session.
- [ ] E-mail login: whitelisted address receives the code in its language (not in spam); a
      non-whitelisted address receives nothing.
- [ ] Admin can add a resident to the whitelist; the resident can then sign in.
- [ ] Create and cancel a reservation; confirmation push (installed PWA) and e-mail arrive.
- [ ] Verify push on supported browsers; on iOS, install the PWA to the home screen before testing.
- [ ] Check-in on site succeeds; away from the complex it is refused.
- [ ] `select * from cron.job_run_details order by start_time desc limit 10;` shows successful runs.
- [ ] Nightly backup ran; UptimeRobot monitors are green.

## 16. Recurring tasks

| When            | Task                                                                         |
| --------------- | ---------------------------------------------------------------------------- |
| Quarterly       | Restore drill into **dev** ([11-backup-dr.md](requirements/11-backup-dr.md)) |
| Before expiry   | Rotate the Microsoft client secret (≤ 24 months) in Entra and Supabase       |
| Yearly          | Renew domain; review Brevo/Meta/Google app status and policy notices         |
| On admin change | Transfer service account ownership; rotate all secrets in § 14               |
