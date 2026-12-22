# Service setup guide: step by step

Register and connect every external service the app needs. Work from top to bottom: each step uses
values saved in an earlier one. Only the owner does these steps, never an AI agent (AGENTS.md rule 10).

| Part                                            | Steps | When                                                             |
| ----------------------------------------------- | ----- | ---------------------------------------------------------------- |
| [A. Test environment](#part-a-test-environment) | 1–12  | **Now.** Test data only.                                         |
| [B. Production](#part-b-production)             | 13–20 | When the app features and legal pages are finished (see step 13) |

Everything is free except the optional domain (~€10/year). Cloudflare R2 (step 17) and possibly
Microsoft (step 15) ask for a payment card even on the free tier.

**Two rules**

- Save every value marked 🔑 in your password manager. Never commit it or put it in a `VITE_*` variable.
- Keep test (`dev`) and production (`prod`) values separate. Never mix them.

**Placeholders used below**

| Placeholder | Meaning                                                                       | Known after |
| ----------- | ----------------------------------------------------------------------------- | ----------- |
| `<domain>`  | Your own domain, if you buy one                                               | Step 2      |
| `<app>`     | App URL without trailing slash, e.g. `https://shared-space-booking.pages.dev` | Step 3      |
| `<ref>`     | Supabase project reference: the first part of `https://<ref>.supabase.co`     | Step 4      |

---

## Part A: Test environment

### Step 1. Prepare your computer and mailbox

1. Create a shared admin mailbox and use it to sign up everywhere, so access survives a change of
   administrator. Turn on 2FA for every account.
2. In your password manager, create two entries: `Shared Space Booking – dev` and `… – prod`.
3. Install Node 22 or newer, then run `npm ci` in the repository folder.

### Step 2. Buy a domain (optional, recommended)

Without a domain, e-mails (including registration codes) will often land in spam or be rejected. Google,
Facebook and Microsoft login and push notifications work without one. Decided (OQ-012): start on
`pages.dev` and set up the domain at go-live.

1. Open the [Cloudflare dashboard](https://dash.cloudflare.com/) and create an account if needed.
2. Go to **Domain Registration → Register Domains** and buy the domain.
   If you already own one elsewhere, choose **Add a domain** and change its name servers as shown.

### Step 3. Cloudflare Pages: host the app

1. Follow [manual-deployment.md](manual-deployment.md) §§ 1–3. Skip this if the app is already online.
2. Save the production URL, e.g. `https://<project>.pages.dev`.
3. Push a branch and open a pull request. Cloudflare builds a preview at a fixed address such as
   `https://<branch>.<project>.pages.dev`. Save it: this is `<app>` for the test environment.
   Keep using the same branch for testing.
4. Go to **Settings → General → Enable access policy** so only your team can open previews.

### Step 4. Supabase: create the test database

1. Sign up at [supabase.com/dashboard](https://supabase.com/dashboard) and click **New project**.
2. Name it `ssb-dev`, choose region **Central EU (Frankfurt)**, and set a long password of letters
   and digits only (other characters must be URL-encoded later). Save it 🔑.
3. Go to **Project Settings → API Keys**. Save the **Project URL** and the **publishable** (or legacy
   `anon`) key. Do not copy the secret / `service_role` key anywhere; Supabase uses it internally.
4. Click **Connect → Session pooler**. Copy the connection string, replace the password placeholder,
   and save it as `SUPABASE_DB_URL` 🔑.
5. Go to **Database → Settings** and turn on **Enforce SSL**.

### Step 5. GitHub: create the tables

1. In the GitHub repository, open **Settings → Environments → New environment** and name it `dev`.
2. Under **Deployment branches**, allow only `main`.
3. Add the environment secret `SUPABASE_DB_URL` with the value from step 4.
4. Add the environment secret `SUPERADMIN_EMAIL`: the first administrator's e-mail address. It is a
   secret so the address never appears in this public repository or its workflow logs.
5. Open **Actions → migrate → Run workflow**. Choose branch `main` and target `dev`.

**Check:** the _Dry run_ and _Apply migrations_ steps are both green. Later migrations reach `dev`
automatically when they are merged to `main`.

### Step 6. Generate keys on your computer

Run both commands and save the results:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
npx web-push generate-vapid-keys
```

| Output              | Save as                |
| ------------------- | ---------------------- |
| First command       | `CRON_SECRET` 🔑       |
| Second, public key  | `VAPID_PUBLIC_KEY`     |
| Second, private key | `VAPID_PRIVATE_KEY` 🔑 |

### Step 7. Brevo: e-mail sending

1. Sign up at [brevo.com](https://www.brevo.com/) and complete the company profile. Brevo may review
   the account before you can send.
2. With a domain: go to **Senders, Domains & Dedicated IPs → Domains → Add a domain**, enter
   `<domain>`, copy the shown records into Cloudflare DNS, then click **Authenticate**.
3. Go to **Senders → Add a sender**. Use the name `Shared Space Booking` and the address
   `noreply@<domain>`. Without a domain, use your admin mailbox and expect poor delivery.
   Save the address as `MAIL_FROM_ADDRESS`.
4. Go to **SMTP & API → API Keys → Generate a new API key**, name it `ssb-dev`, and save it as
   `BREVO_API_KEY` 🔑.
5. Go to **Security → Authorised IPs** and keep IP blocking **off**; Supabase's IP addresses change.

### Step 8. Supabase: deploy the Edge Functions

1. Copy [supabase/functions/.env.example](../supabase/functions/.env.example) to
   `%USERPROFILE%\ssb-dev-functions.env`. This is **outside** the repository on purpose.
2. Fill it in:

   | Variable                                | Value                                          |
   | --------------------------------------- | ---------------------------------------------- |
   | `APP_URL`                               | `<app>` from step 3                            |
   | `CRON_SECRET`                           | Step 6                                         |
   | `BREVO_API_KEY`, `MAIL_FROM_ADDRESS`    | Step 7                                         |
   | `MAIL_FROM_NAME`                        | `Shared Space Booking`                         |
   | `VAPID_SUBJECT`                         | `mailto:` followed by your admin mailbox       |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Step 6                                         |
   | `SEND_EMAIL_HOOK_SECRET`                | Leave empty for now; you fill it in at step 10 |

3. In the repository folder, run (replace `<ref>`):

   ```powershell
   npx supabase login
   npx supabase secrets set --project-ref <ref> --env-file "$env:USERPROFILE\ssb-dev-functions.env"
   npx supabase functions deploy auth-send-email --project-ref <ref> --no-verify-jwt
   npx supabase functions deploy dispatch-notifications --project-ref <ref> --no-verify-jwt
   ```

   `--no-verify-jwt` is intended: both functions check their own secret.

**Check:** both functions are listed under **Edge Functions** in the Supabase dashboard.

### Step 9. Supabase: add the first data

1. Open **SQL Editor** in the Supabase project and connect the notification job. Replace the
   placeholders:

   ```sql
   select vault.create_secret('https://<ref>.supabase.co/functions/v1/dispatch-notifications', 'dispatch_url');
   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
   ```

2. Open **Actions → seed → Run workflow**. Choose branch `main` and the same target as in step 5.
   It runs [seed.prod.sql](../supabase/seed.prod.sql): it whitelists `SUPERADMIN_EMAIL` as admin and
   adds the bookable resources with their opening hours. Running it again is safe: it keeps
   resources an admin has edited. It never adds the fake users of `seed.sql`.

   The schema does not yet support the pool, the 4-place sauna, the 10-minute minimum or lead times
   and seasons. Until a migration adds them, the seed uses a 15-minute minimum and an exclusive
   1-place sauna, and leaves out the pool. See the header of `seed.prod.sql`.

**Check:** the workflow's _Summary_ step shows `admins: 1`, `resources: 9`, `opening hours: 63`, and
`select jobname, schedule from cron.job;` returns 4 jobs.

### Step 10. Supabase: configure sign-in

1. **Authentication → URL Configuration:** set **Site URL** to `<app>`. Add the redirect URLs
   `<app>/auth/callback` and `http://localhost:5173/auth/callback`: provider sign-in returns there (FR-AUTH-001).
2. **Authentication → Sign In / Providers → User Signups:** **Allow new users to sign up** on,
   **anonymous sign-ins** off. Sign-up stays on because the whitelist hook blocks strangers.
3. **Authentication → Sign In / Providers → Email:** enabled, **Confirm email** on, OTP length `6`, OTP
   expiry `900` seconds, minimum password length `10`, no required characters. Residents still cannot use it
   until an admin switches on e-mail + password in the app (FR-AUTH-007).
4. **Authentication → Hooks → Customize Access Token:** type **Postgres**, schema `public`, function
   `custom_access_token_hook`. Enable it. **This is the whitelist; do not skip it.**
5. **Authentication → Hooks → Send Email:** type **HTTPS**, URL
   `https://<ref>.supabase.co/functions/v1/auth-send-email`. Generate the secret (`v1,whsec_…`) and
   save it 🔑, but do not enable the hook yet.
6. Put that secret in your env file as `SEND_EMAIL_HOOK_SECRET` and run the
   `npx supabase secrets set …` command from step 8 again.
7. Now enable the Send Email hook.

Leave automatic identity linking on: the same e-mail address across providers is the same user.

### Step 11. Google: register the login

1. Open [console.cloud.google.com](https://console.cloud.google.com/) and create the project `ssb-dev`.
2. **Google Auth Platform → Branding:** enter the app name, support e-mail and home page `<app>`.
   Add the authorized domains `supabase.co` and your app's domain.
3. **Audience:** choose **External**, then **Publish app**. No verification is needed for the basic
   profile data the app uses.
4. **Clients → Create client → Web application:**
   - Authorized JavaScript origin: `<app>`
   - Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`
5. Copy the **Client ID** and **Client secret** 🔑 into Supabase **Authentication → Sign In /
   Providers → Google** and enable it.

### Step 12. Connect the app to Supabase and test

1. In Cloudflare, open the Pages project → **Settings → Variables and Secrets** and set these for
   **Preview** only:

   | Variable                  | Value                            |
   | ------------------------- | -------------------------------- |
   | `VITE_SUPABASE_URL`       | Project URL from step 4          |
   | `VITE_SUPABASE_ANON_KEY`  | Publishable / `anon` key, step 4 |
   | `VITE_VAPID_PUBLIC_KEY`   | `VAPID_PUBLIC_KEY` from step 6   |
   | `VITE_CONTROLLER_NAME`    | Residents' association (OQ-007)  |
   | `VITE_CONTROLLER_ADDRESS` | Its postal address               |
   | `VITE_CONTROLLER_EMAIL`   | Its contact e-mail               |

2. Redeploy the preview. Variables only take effect in a new build.

**Check**, in a private browser window:

- [ ] `<app>` sends you to the login page.
- [ ] You can sign in with Google using your whitelisted address.
- [ ] With e-mail + password switched on in the admin settings, a confirmation code arrives at your
      whitelisted address. Switched off, no code arrives.
- [ ] An address that is not whitelisted cannot sign in, sees "not on the residents list" and receives no
      e-mail.
- [ ] `<app>/privacy`, `<app>/data-deletion` and `<app>/imprint` show the residents' association.

The Microsoft and Facebook buttons do not work yet; they come in steps 15 and 16.

**You can stop here** until the app is ready for residents.

---

## Part B: Production

### Step 13. Confirm you are ready

The repository is still a foundation, not a finished product. Do not continue until:

- [ ] All required app features are built and all CI checks are green.
- [ ] The privacy policy, imprint and data-deletion pages are online (FR-AUTH-006). Facebook requires
      public privacy and data-deletion URLs.
- [ ] The privacy policy and imprint name the residents' association as data controller (OQ-007).
- [ ] The resources in the database match the approved values in
      [06-business-rules.md](requirements/06-business-rules.md).
- [ ] The `apply_retention()` database job anonymises reservations older than 12 months (NFR-RET-001). The
      current version still deletes them.

### Step 14. Repeat Part A for production

Optional: if you have a domain, first open the Pages project → **Custom domains → Set up a custom
domain** and add e.g. `booking.<domain>`. That address, or else the `pages.dev` production URL, is
now `<app>`.

Then repeat these steps with **new** keys and passwords:

| Repeat  | What is different for production                                                                                                                                |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Step 4  | Project name `ssb-prod`.                                                                                                                                        |
| Step 5  | Environment `prod`, with yourself as **Required reviewer**. Run the workflow with target `prod` and approve it.                                                 |
| Step 6  | New keys. Never regenerate the VAPID keys later: existing push subscriptions would stop working.                                                                |
| Step 7  | Only item 4: a new API key named `ssb-prod`.                                                                                                                    |
| Step 8  | File `ssb-prod-functions.env`; change the file name in the command too.                                                                                         |
| Step 9  | New `cron_secret`; run the **seed** workflow with target `prod` and approve it. **Never run `seed.sql` on production.**                                         |
| Step 10 | Redirect URL `<app>/auth/callback` only, no localhost.                                                                                                          |
| Step 11 | Google project `ssb-prod`; also add the privacy policy URL under **Branding**.                                                                                  |
| Step 12 | Set the variables for **Production**, then **Deployments → latest production → Retry deployment**. This opens login on the public site, so do this repeat last. |

When finished, delete both local `.env` files or keep them only in encrypted storage.

### Step 15. Microsoft: register the login

1. Open [entra.microsoft.com](https://entra.microsoft.com/). You need an Entra tenant; a free Azure
   account creates one.
2. **App registrations → New registration:**
   - Name: `Shared Space Booking`
   - Account types: **Accounts in any organizational directory and personal Microsoft accounts**
   - Redirect URI: platform **Web**, `https://<ref>.supabase.co/auth/v1/callback`
3. **Certificates & secrets → New client secret:** choose up to 24 months. Copy the **Value** 🔑
   immediately; it is shown once. Add a calendar reminder one month before it expires.
4. **Token configuration → Add optional claim → ID:** add `email`, and `xms_edov` if it is listed.
5. **Branding & properties:** enter the home page `<app>` and the privacy policy URL `<app>/privacy`.
6. In Supabase **Sign In / Providers → Azure**, enter the Application (client) ID and the secret
   value. Leave **Azure Tenant URL** empty, then enable it.

### Step 16. Facebook: register the login

1. Open [developers.facebook.com](https://developers.facebook.com/), register as a developer, and
   choose **Create app** → use case **Authenticate and request data from users with Facebook Login**.
2. **Use cases → Facebook Login → Customize:** add the **email** permission.
3. **Settings → Valid OAuth Redirect URIs:** `https://<ref>.supabase.co/auth/v1/callback`.
4. **App settings → Basic:** enter the app domain, privacy policy URL `<app>/privacy`, data deletion
   instructions URL `<app>/data-deletion`, category, icon and contact e-mail.
5. Copy the **App ID** and **App secret** 🔑 into Supabase **Sign In / Providers → Facebook** and
   enable it.
6. Switch **App mode** to **Live**. Until then only app testers can sign in. Meta may ask for
   business verification.

To test Facebook or Microsoft in the test environment as well, add the `dev` callback URL to the
same app and enter the same ID and secret in the `ssb-dev` project.

### Step 17. Cloudflare R2: nightly backups

1. Install `age`, open a new terminal, and create the encryption key **outside** the repository:

   ```powershell
   winget install FiloSottile.age
   age-keygen -o "$env:USERPROFILE\ssb-backup-key.txt"
   ```

2. Save the public key (`age1…`) as `AGE_RECIPIENT`. Store the key file 🔑 in your password manager
   **and** on an offline medium, then delete it from your computer. **Without it, backups cannot be
   restored.**
3. In Cloudflare, open **R2 Object Storage**, activate it, and choose **Create bucket**: name
   `ssb-backups`, location hint **Eastern Europe** or **Western Europe**. Do **not** choose _EU
   jurisdiction_; the backup workflow uses a different endpoint.
4. Copy the **Account ID** from the R2 overview page.
5. **Manage API tokens → Create API token:** permission **Object Read & Write**, only for
   `ssb-backups`. Save the **Access Key ID** 🔑 and **Secret Access Key** 🔑; the secret is shown once.
6. In GitHub, create the environment `prod-backup`: deployment branch `main`, **no** reviewer
   (it runs at night). Add these secrets:

   | Secret                                     | Value                                   |
   | ------------------------------------------ | --------------------------------------- |
   | `SUPABASE_DB_URL`                          | The **production** value, as in step 14 |
   | `AGE_RECIPIENT`                            | Public key from item 2                  |
   | `R2_ACCOUNT_ID`                            | Item 4                                  |
   | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Item 5                                  |
   | `R2_BUCKET`                                | `ssb-backups`                           |

7. Run **Actions → backup → Run workflow**.

**Check:** the bucket contains three `.sql.age` files under `daily/<timestamp>/`. Then do one restore
drill as described in [11-backup-dr.md](requirements/11-backup-dr.md).

### Step 18. GitHub: protect the repository

In the repository **Settings**:

1. **Advanced Security:** turn on secret scanning, push protection, Dependabot alerts and security
   updates. CodeQL already runs from its workflow.
2. **Rules → Rulesets → New** for branch `main`: require a pull request, block force pushes and
   deletions, and require these checks:
   - `lint · types · unit · i18n · db-lite · build`
   - `database (pgTAP + type drift)`
   - `edge functions (deno check + lint)`
   - `e2e (desktop, Android, iPhone, iPad)`
   - `lighthouse budgets`
3. **Actions → General:** set workflow permissions to **Read repository contents**; do not allow
   Actions to approve pull requests.
4. **Collaborators:** only people who need write access, all with 2FA.

### Step 19. UptimeRobot: monitoring

1. Sign up at [uptimerobot.com](https://uptimerobot.com/) with the admin mailbox as alert contact.
2. Add two HTTP(s) monitors, each every 5 minutes:

   | Monitor  | URL                                                                      |
   | -------- | ------------------------------------------------------------------------ |
   | App      | `<app>/`                                                                 |
   | Supabase | `https://<ref>.supabase.co/auth/v1/health?apikey=<prod publishable key>` |

**Check:** both are green. The second also helps prevent Supabase from pausing the free project after
7 days without traffic.

Skip Sentry for now: the app has a `VITE_SENTRY_DSN` setting but no Sentry code. When it is added, use
the **EU (Germany)** region and keep PII sending off ([12-privacy-gdpr.md](requirements/12-privacy-gdpr.md)).

### Step 20. Go-live check

Test in a private browser window on a phone and a desktop:

- [ ] `<app>` loads over HTTPS, and refreshing `/login` still shows the app.
- [ ] [securityheaders.com](https://securityheaders.com/) shows a good result for `<app>`.
- [ ] Google, Facebook and Microsoft login work with a whitelisted address. If you switch on e-mail +
      password, registration and login with it work too.
- [ ] The e-mail code arrives in the user's language and not in spam.
- [ ] An address that is not whitelisted gets the "residents only" error, or no e-mail.
- [ ] An admin can whitelist a resident, who can then sign in.
- [ ] Creating and cancelling a reservation sends a push notification and an e-mail.
- [ ] Push works on iOS after installing the app to the home screen.
- [ ] Optional check-in works and does not ask for location. The check-in push has a "Check in"
      button (Android, desktop) that checks in from the notification.
- [ ] On a phone in the browser, the install popup appears on the home screen from the second visit;
      "Not now" hides it. It never appears in the installed app, on a tablet or on a desktop.
- [ ] In flight mode, the installed app opens, "My reservations" shows the last data with the
      offline banner, and booking, cancelling and check-in buttons are disabled.
- [ ] After the next deployment, an open app shows "A new version is available." with "Reload".
- [ ] `select * from cron.job_run_details order by start_time desc limit 10;` shows successful runs.
- [ ] The nightly backup ran and both monitors are green.

After the first production deployment, migrations are **append-only**: remove the pre-go-live
exception from rule 7 in `AGENTS.md`, and never edit a merged migration again. Fix mistakes with a
new migration.

---

## Reference

### Recurring tasks

| When            | Task                                                                            |
| --------------- | ------------------------------------------------------------------------------- |
| Quarterly       | Restore drill into `dev` ([11-backup-dr.md](requirements/11-backup-dr.md))      |
| Before expiry   | Renew the Microsoft client secret in Entra and Supabase (at most 24 months)     |
| Yearly          | Renew the domain; review Brevo, Meta and Google app status                      |
| On admin change | Transfer service accounts; rotate all secrets below (new VAPID keys reset push) |

If you change the app address later, update it in: Supabase URL Configuration, the `APP_URL` Edge
Function secret, the Google client and branding, Microsoft branding, Meta app domains and UptimeRobot.

### Where each secret is stored

Keep a copy of each in the password manager, except the `service_role` key, which never leaves Supabase.

| Secret                                     | Stored in                                                         |
| ------------------------------------------ | ----------------------------------------------------------------- |
| `SUPABASE_DB_URL` (contains DB password)   | GitHub environments `dev`, `prod`, `prod-backup`                  |
| `SUPERADMIN_EMAIL` (personal data)         | GitHub environments `dev`, `prod`                                 |
| `service_role` / secret API key            | Supabase only (provided to functions automatically)               |
| `CRON_SECRET`                              | Supabase Vault `cron_secret` **and** Edge Function secret (equal) |
| `SEND_EMAIL_HOOK_SECRET`                   | Edge Function secret                                              |
| `BREVO_API_KEY`                            | Edge Function secret                                              |
| `VAPID_PRIVATE_KEY`                        | Edge Function secret                                              |
| Google / Facebook / Microsoft secrets      | Supabase Auth provider settings                                   |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | GitHub environment `prod-backup`                                  |
| `age` private key                          | Password manager and offline medium **only**                      |

Safe to be public: Supabase URL, publishable / `anon` key, VAPID public key, Sentry DSN.
