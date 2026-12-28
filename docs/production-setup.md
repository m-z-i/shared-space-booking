# Environment setup and release guide

This guide sets up two hosted environments for the app and explains how to move a change from your
computer to the residents. Work from top to bottom: each step uses values saved in an earlier one.
Only the owner does these steps, never an AI agent (AGENTS.md rule 10).

Menu names were checked against the providers' dashboards in December 2026. Providers rename menus
from time to time; if a label differs, look for the nearest match or use the dashboard's search box.

## Contents

| Part                                                                                 | Steps | When                                                 |
| ------------------------------------------------------------------------------------ | ----- | ---------------------------------------------------- |
| [A. Accounts, hosting and branches](#part-a-accounts-hosting-and-branches)           | 1–4   | **Now**, once                                        |
| [B. Staging environment](#part-b-staging-environment)                                | 5–14  | **Now.** Test data only                              |
| [C. Production environment](#part-c-production-environment)                          | 15–24 | When the app and legal pages are ready (step 15)     |
| [D. Daily work: from idea to production](#part-d-daily-work-from-idea-to-production) | –     | Every change, after parts A–C                        |
| [Reference](#reference)                                                              | –     | Recurring tasks, where secrets live, troubleshooting |

## The environments at a glance

| Environment             | Who uses it             | Cloudflare Pages project | Web address                                              | Database (Supabase) | Git branch         |
| ----------------------- | ----------------------- | ------------------------ | -------------------------------------------------------- | ------------------- | ------------------ |
| **Local**               | You, while coding       | –                        | `http://localhost:5173`                                  | `ssb-dev`           | any feature branch |
| **PR preview**          | You, to test one change | `<staging>`              | `https://<branch>.<staging>.pages.dev`                   | `ssb-dev`           | the feature branch |
| **Staging** (`staging`) | You and test admins     | `<staging>`              | `https://<staging>.pages.dev`                            | `ssb-dev`           | `main`             |
| **Production** (`prod`) | Residents and admins    | `<prod>`                 | `https://<prod>.pages.dev` or `https://booking.<domain>` | `ssb-prod`          | `prod`             |

```mermaid
flowchart LR
  F[feature branch] -->|pull request| M[main = staging]
  M -->|release pull request| P[production]
```

How it works:

- There are **two Cloudflare Pages projects** built from the same repository: `<staging>` builds
  `main` and every pull request, `<prod>` builds only the `prod` branch. Each project has its
  own variables, so staging can never use the production database and the other way round. (A
  single project cannot hold separate preview values in every dashboard, and the `VITE_*` values are
  baked into the app at build time.)
- Every pull request gets its own preview site and runs all automatic checks (CI).
- Merging into `main` updates **staging** automatically: the site is rebuilt and new database
  migrations are applied to `ssb-dev`.
- Nothing reaches residents until you open a **release pull request** from `main` into `prod`
  and run the production migration. Production is never changed by accident.

**Cost:** everything is free except the optional domain (about €10 per year). Cloudflare R2
(step 21), Cloudflare Zero Trust (step 3) and Microsoft Azure (step 19) may ask for a payment card
even on their free plans. R2 has no spending cap, so the backup workflow refuses to upload once
the bucket would pass 8 GB of the free 10 GB (see
[11-backup-dr.md](requirements/11-backup-dr.md#free-tier-guard)). The Cloudflare free plan includes 500 builds per month for all projects
together, which is plenty for both Pages projects. Supabase allows two free projects per organisation: exactly `ssb-dev` and
`ssb-prod`.

**Three rules**

- Save every value marked 🔑 in your password manager the moment you see it; some are shown only
  once. Never commit it, never paste it into a chat or issue, never put it in a `VITE_*` variable
  (those end up in the public app).
- Keep staging and production values separate. Never mix them: new passwords and keys for each.
- Never put real residents' data into staging.

**Placeholders**

| Placeholder | Meaning                                                                      | Known after |
| ----------- | ---------------------------------------------------------------------------- | ----------- |
| `<domain>`  | Your own domain, if you buy one                                              | Step 2      |
| `<staging>` | Staging Cloudflare Pages project name, e.g. `ssb-staging`                    | Step 3      |
| `<prod>`    | Production Cloudflare Pages project name, e.g. `shared-space-booking`        | Step 3      |
| `<app>`     | App address without a trailing slash. Staging: `https://<staging>.pages.dev` | Step 3 / 16 |
| `<ref>`     | Supabase project reference: the first part of `https://<ref>.supabase.co`    | Step 5      |

---

## Part A: Accounts, hosting and branches

### Step 1. Prepare your computer and mailbox

1. Create a shared admin mailbox (for example a new Gmail address for the residents' association)
   and use it to sign up everywhere. Then access survives a change of administrator.
2. Turn on two-factor authentication (2FA) for every account you create in this guide.
3. In your password manager, create two entries: `Shared Space Booking – dev` and
   `Shared Space Booking – prod`. Add a note field to each for the values you collect.
4. Install the tools:

   | Tool     | How                                                                                                 |
   | -------- | --------------------------------------------------------------------------------------------------- |
   | Git      | [git-scm.com/downloads](https://git-scm.com/downloads)                                              |
   | Node 24+ | [nodejs.org](https://nodejs.org/) → LTS installer. CI and Cloudflare use Node 24 (`.node-version`). |
   | VS Code  | Optional, [code.visualstudio.com](https://code.visualstudio.com/)                                   |

5. Open a **new** PowerShell window, go to the repository folder and run `npm ci`.

**Check:** `node --version` prints `v24` or newer, and `npm ci` ends without errors.

### Step 2. Buy a domain (optional, recommended for production)

Without a domain, e-mails (including registration codes) often land in spam or are rejected. Google,
Facebook and Microsoft login and push notifications work without one. Decided (OQ-012): start on
`pages.dev` and set up the domain at go-live.

1. Open the [Cloudflare dashboard](https://dash.cloudflare.com/) and create an account with the
   admin mailbox.
2. In the left menu, open **Domain Registration → Register Domains**, search for a name and buy it.
   If you already own a domain elsewhere, choose **Add a domain** (or **Onboard a domain**) on the
   **Account home** page and change the name servers at your current registrar as shown.

### Step 3. Cloudflare Pages: two projects and two branches

We use two long-lived branches, `main` (staging) and `prod` (what residents see), and one
Cloudflare Pages project for each. In Cloudflare's words, each project has a "production branch":
for `<staging>` that is `main`, for `<prod>` it is `prod`. Each project has exactly one set of
variables, which is all we need. Note the three different things called "prod": the Git branch `prod`,
the Cloudflare project `<prod>` and the GitHub environment `prod` (step 4).

1. Create the `prod` branch from the current `main` (skip this if it already exists). In the
   repository folder run:

   ```powershell
   git fetch origin
   git push origin origin/main:refs/heads/prod
   ```

2. **Production project.** If the app is not online yet, follow
   [manual-deployment.md](manual-deployment.md) §§ 1–3 first. That project becomes `<prod>`; save
   its name. In Cloudflare open **Workers & Pages** (left menu, under **Compute**) → `<prod>` →
   **Settings → Build → Branch control**, click **Edit** (pencil icon) and set:

   | Field                                          | Value    |
   | ---------------------------------------------- | -------- |
   | Production branch                              | `prod`   |
   | Enable automatic production branch deployments | on       |
   | Preview branch                                 | **None** |

   Click **Save**. Pull requests no longer build in this project, so production values can never
   reach a preview.

3. **Staging project.** Create a second project the same way as in
   [manual-deployment.md](manual-deployment.md) § 2 (**Workers & Pages → Create application →
   Pages → Import an existing Git repository**, same repository and build settings), with:

   | Field             | Value                                |
   | ----------------- | ------------------------------------ |
   | Project name      | `ssb-staging` (or another free name) |
   | Production branch | `main`                               |

   Click **Save and Deploy**. Save the name as `<staging>`. Then **Settings → Build → Branch control**:
   automatic deployments on, **Preview branch: All non-Production branches**.

4. From now on:
   - `https://<staging>.pages.dev` always shows the newest `main`: this is the **staging** `<app>`.
   - Every other branch gets `https://<branch>.<staging>.pages.dev` (lower case; `/` becomes `-`).
   - `https://<prod>.pages.dev` shows the `prod` branch.

5. Protect the staging project so only your team can open it. Previews are protected with one
   switch, the staging address needs an Access application:
   1. `<staging>` → **Settings → General → Access policy → Enable**. On first use Cloudflare asks you
      to choose a Zero Trust team name and the **Free** plan.
   2. Open **Zero Trust** (left menu) → **Access → Applications**. Open the application Cloudflare
      just created for `<staging>` (or **Add an application → Self-hosted**) and make sure its
      public hostnames include both `<staging>.pages.dev` and `*.<staging>.pages.dev`.
   3. In its policy, choose action **Allow**, include **Emails**, and list only the admin mailbox and
      your testers' addresses. Save.

   The `<prod>` project stays public.

**Check:** in a private browser window, `https://<staging>.pages.dev` asks for a Cloudflare Access
login code, and `https://<prod>.pages.dev` opens the app directly.

### Step 4. GitHub: environments and branch protection

1. In the GitHub repository, open **Settings → Environments → New environment**, name it `staging` and
   click **Configure environment**. Under **Deployment branches and tags** choose **Selected branches
   and tags** and add `main`. Click **Save protection rules**.
2. Create a second environment `prod`:
   - Tick **Required reviewers** and add yourself (and a second admin if you have one).
   - **Deployment branches and tags → Selected branches and tags:** add `main` and `prod`.
3. Open **Settings → Rules → Rulesets → New ruleset → New branch ruleset**:

   | Field                                 | Value                                                                                                           |
   | ------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
   | Ruleset name                          | `protect main and prod`                                                                                         |
   | Enforcement status                    | **Active**                                                                                                      |
   | Target branches → **Add target**      | **Include default branch**, and **Include by pattern** `prod`                                                   |
   | Restrict deletions                    | on                                                                                                              |
   | Block force pushes                    | on                                                                                                              |
   | Require a pull request before merging | on; required approvals `0` if you work alone, `1` with a second developer                                       |
   | Require status checks to pass         | on; add the checks listed below. Leave **Require branches to be up to date** off (hotfix back-merges need that) |

   Required status checks (type the name, then pick it from the list; a check appears in the list only
   after it has run once on a pull request):

   - `lint · types · unit · i18n · db-lite · build`
   - `database (pgTAP + type drift)`
   - `edge functions (deno check + lint)`
   - `e2e (desktop, Android, iPhone, iPad)`
   - `lighthouse budgets`

   Do **not** turn on **Require linear history**: release and hotfix pull requests use merge commits.
   Click **Create**.

4. **Settings → General → Pull Requests:** allow **squash merging** and **merge commits**, turn off
   rebase merging, and turn on **Automatically delete head branches**.

The remaining GitHub security settings follow in step 22.

---

## Part B: Staging environment

Staging is a full copy of the system with test data. Use it to try every change before
residents see it.

### Step 5. Supabase: create the staging database

1. Sign up at [supabase.com/dashboard](https://supabase.com/dashboard) with the admin mailbox. Create
   an organisation (plan **Free**) if asked.
2. Click **New project**:

   | Field             | Value                                                                     |
   | ----------------- | ------------------------------------------------------------------------- |
   | Project name      | `ssb-dev`                                                                 |
   | Database password | Click **Generate a password**, or 24+ letters and digits only. Save it 🔑 |
   | Region            | **Central EU (Frankfurt)**                                                |

   Letters and digits only, because other characters must be URL-encoded later.

3. Wait until the project is ready (about two minutes). The `<ref>` is the random part of the browser
   address: `supabase.com/dashboard/project/<ref>`.
4. Click **Connect** at the top of the page. On the **Connection String** tab, choose type **URI**
   and method **Session pooler**. Copy the string, replace `[YOUR-PASSWORD]` with the password from
   item 2, and save it as `SUPABASE_DB_URL` 🔑.
5. In the same dialog, or under **Project Settings → Data API**, save the **Project URL**
   (`https://<ref>.supabase.co`).
6. Open **Project Settings → API Keys**. Save the **Publishable key** (`sb_publishable_…`). Never
   copy the **Secret key** or the legacy `service_role` key anywhere; Supabase gives it to the Edge
   Functions automatically. If the page only shows legacy keys, use the legacy `anon` key instead.
7. Open **Database → Settings** (left menu, under **Configuration**) → **SSL Configuration** and turn
   on **Enforce SSL on incoming connections**.

### Step 6. GitHub: create the tables

1. Open **Settings → Environments → staging** (from step 4) → **Environment secrets → Add environment
   secret**:

   | Name               | Value                                                              |
   | ------------------ | ------------------------------------------------------------------ |
   | `SUPABASE_DB_URL`  | Step 5                                                             |
   | `SUPERADMIN_EMAIL` | E-mail address of the first administrator (your own login address) |

   `SUPERADMIN_EMAIL` is a secret so the address never appears in this public repository or its logs.

2. Open **Actions → migrate → Run workflow** (button on the right). Choose branch `main` and target
   `staging`, then click **Run workflow**.

**Check:** the run is green, including the _Dry run_ and _Apply migrations_ steps. From now on, new
migrations reach staging automatically when they are merged to `main`.

### Step 7. Generate keys on your computer

Run both commands in PowerShell and save the results:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
npx web-push generate-vapid-keys
```

| Output              | Save as                |
| ------------------- | ---------------------- |
| First command       | `CRON_SECRET` 🔑       |
| Second, public key  | `VAPID_PUBLIC_KEY`     |
| Second, private key | `VAPID_PRIVATE_KEY` 🔑 |

### Step 8. Brevo: e-mail sending

1. Sign up at [brevo.com](https://www.brevo.com/) with the admin mailbox (plan **Free**, 300 e-mails
   per day) and complete the company profile. Brevo may review the account before you can send.
2. Only with a domain: open the account menu (your name, top right) → **Senders, Domains & Dedicated
   IPs → Domains → Add a domain**. Enter `<domain>`, choose to authenticate it yourself, copy each
   shown DNS record into Cloudflare (**your domain → DNS → Records → Add record**), then click
   **Authenticate this email domain**.
3. **Senders, Domains & Dedicated IPs → Senders → Add sender:** name `Shared Space Booking`, address
   `noreply@<domain>`. Without a domain, use the admin mailbox and confirm the code Brevo sends to it;
   expect poor delivery. Save the address as `MAIL_FROM_ADDRESS`.
4. Account menu → **SMTP & API → API Keys → Generate a new API key**. Name it `ssb-dev` and save it
   as `BREVO_API_KEY` 🔑. It is shown only once.
5. Account menu → **Security → Authorized IPs**. For **API keys**, click **Deactivate blocking**.
   Supabase sends from changing IP addresses; with blocking on, e-mails stop after a while.

### Step 9. Supabase: deploy the Edge Functions

1. Copy [supabase/functions/.env.example](../supabase/functions/.env.example) to
   `%USERPROFILE%\ssb-dev-functions.env`. This is **outside** the repository on purpose, so it can
   never be committed.
2. Open the copy in a text editor and fill it in:

   | Variable                                | Value                                          |
   | --------------------------------------- | ---------------------------------------------- |
   | `APP_URL`                               | Staging `<app>`: `https://<staging>.pages.dev` |
   | `CRON_SECRET`                           | Step 7                                         |
   | `BREVO_API_KEY`, `MAIL_FROM_ADDRESS`    | Step 8                                         |
   | `MAIL_FROM_NAME`                        | `Shared Space Booking (staging)`               |
   | `VAPID_SUBJECT`                         | `mailto:` followed by the admin mailbox        |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Step 7                                         |
   | `SEND_EMAIL_HOOK_SECRET`                | Leave empty for now; you fill it in at step 11 |

3. In the repository folder, run (replace `<ref>`). The first command opens a browser to log in.

   ```powershell
   npx supabase login
   npx supabase secrets set --project-ref <ref> --env-file "$env:USERPROFILE\ssb-dev-functions.env"
   npx supabase functions deploy auth-send-email --project-ref <ref> --no-verify-jwt
   npx supabase functions deploy dispatch-notifications --project-ref <ref> --no-verify-jwt
   ```

   `--no-verify-jwt` is intended: both functions check their own secret.

**Check:** both functions are listed under **Edge Functions** in the Supabase dashboard, and
**Edge Functions → Secrets** lists the variables from item 2.

### Step 10. Supabase: add the first data

1. Open **SQL Editor** in the Supabase project, click **+ → Create a new snippet**, paste the lines
   below with your values, and click **Run**. They connect the notification job:

   ```sql
   select vault.create_secret('https://<ref>.supabase.co/functions/v1/dispatch-notifications', 'dispatch_url');
   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
   ```

2. In GitHub, open **Actions → seed → Run workflow**. Choose branch `main` and target `staging`. It runs
   [seed.prod.sql](../supabase/seed.prod.sql): it whitelists `SUPERADMIN_EMAIL` as admin and adds
   the bookable resources with their opening hours. Running it again is safe: it keeps resources an
   admin has edited. It never adds the fake users of `seed.sql`.

**Check:** the workflow's _Summary_ step shows `admins: 1`, `resources: 10`, `opening hours: 70`,
and `select jobname, schedule from cron.job;` in the SQL Editor returns 5 jobs.

### Step 11. Supabase: configure sign-in

All items are under **Authentication** in the left menu.

1. **Configuration → URL Configuration:**
   - **Site URL:** `https://<staging>.pages.dev`
   - **Redirect URLs → Add URL**, one at a time:
     - `https://<staging>.pages.dev/auth/callback`
     - `https://*.<staging>.pages.dev/auth/callback` (every pull request preview)
     - `http://localhost:5173/auth/callback` (your computer)

   Provider sign-in returns to these addresses (FR-AUTH-001). Never use a broader pattern such as
   `https://*.pages.dev/**`: anyone can create a site there.

2. **Configuration → Sign In / Providers → User Signups:** **Allow new users to sign up** on,
   **Allow anonymous sign-ins** off, **Confirm email** on. Click **Save changes**. Sign-up stays on
   because the whitelist hook (item 4) blocks strangers.
3. Same page, **Auth Providers → Email:** **Enable Email provider** on, **Secure email change** on,
   **Minimum password length** `10`, **Password requirements** none, **Email OTP Expiration** `900`
   seconds, **Email OTP Length** `6`. Click **Save**. Residents still cannot use e-mail + password
   until an admin switches it on in the app (FR-AUTH-007).
4. **Configuration → Auth Hooks → Add hook → Customize Access Token (JWT) Claims hook:** type
   **Postgres**, schema `public`, function `custom_access_token_hook`. Enable it and click
   **Create hook**. **This is the whitelist; do not skip it.**
5. **Auth Hooks → Add hook → Send Email hook:** type **HTTPS**, URL
   `https://<ref>.supabase.co/functions/v1/auth-send-email`. Click **Generate secret**, copy the
   secret (`v1,whsec_…`) and save it as `SEND_EMAIL_HOOK_SECRET` 🔑. Leave the hook **disabled** and
   click **Create hook**.
6. Put that secret into `ssb-dev-functions.env` and run the `npx supabase secrets set …` command from
   step 9 again.
7. Edit the Send Email hook again and enable it.

Leave automatic identity linking on: the same e-mail address across providers is the same user.

### Step 12. Google: register the login

1. Open [console.cloud.google.com](https://console.cloud.google.com/) with the admin mailbox. Use the
   project picker at the top → **New project**, name it `ssb-dev`, and select it.
2. Search for **Google Auth Platform** in the top search box and click **Get started**.
3. **Branding:** app name `Shared Space Booking (staging)`, user support e-mail and developer
   contact = the admin mailbox. Under **Authorized domains** add `supabase.co`.
4. **Audience:** user type **External**. Under **Publishing status** click **Publish app** and
   confirm. No verification is needed for the basic profile data the app uses (e-mail, name).
5. **Clients → Create client:** application type **Web application**, name `ssb-dev web`.
   - **Authorized JavaScript origins:** `https://<staging>.pages.dev`
   - **Authorized redirect URIs:** `https://<ref>.supabase.co/auth/v1/callback`

   Click **Create**, then save the **Client ID** and **Client secret** 🔑 (the secret is shown in
   full only now; download the JSON if offered).

6. In Supabase, open **Authentication → Sign In / Providers → Google**, turn it on, paste the
   client ID and secret, and click **Save**.

### Step 13. Cloudflare: connect the app to the staging database

1. In Cloudflare, open the **`<staging>`** project → **Settings → Variables and Secrets**, click
   **Add**, and add these as type **Text**. If the page shows an environment selector (Production /
   Preview), add them to **both**, so `main` and every pull request preview use staging.

   | Variable                  | Value                           |
   | ------------------------- | ------------------------------- |
   | `VITE_SUPABASE_URL`       | Project URL from step 5         |
   | `VITE_SUPABASE_ANON_KEY`  | Publishable key from step 5     |
   | `VITE_VAPID_PUBLIC_KEY`   | `VAPID_PUBLIC_KEY` from step 7  |
   | `VITE_CONTROLLER_NAME`    | Residents' association (OQ-007) |
   | `VITE_CONTROLLER_NAME_HU` | Optional: its name in Hungarian |
   | `VITE_CONTROLLER_NAME_EN` | Optional: its name in English   |
   | `VITE_CONTROLLER_NAME_DE` | Optional: its name in German    |
   | `VITE_CONTROLLER_NAME_FR` | Optional: its name in French    |
   | `VITE_CONTROLLER_NAME_ES` | Optional: its name in Spanish   |
   | `VITE_CONTROLLER_ADDRESS` | Its postal address              |
   | `VITE_CONTROLLER_EMAIL`   | Its contact e-mail              |

   Click **Save**. Never add these staging values to the `<prod>` project.

2. Variables only take effect in a new build: `<staging>` → **Deployments** → latest `main`
   deployment → `…` → **Retry deployment**.
3. For local development, create `.env.local` in the repository folder (it is ignored by git) with
   the same six `VITE_*` lines, then run `npm run dev`.

### Step 14. Test staging

In a private browser window, open `https://<staging>.pages.dev` and pass the Cloudflare Access
login first.

- [ ] The app sends you to the login page.
- [ ] You can sign in with Google using the `SUPERADMIN_EMAIL` address, and you see the admin menu.
- [ ] As admin, whitelist a second test address you own; it can then sign in.
- [ ] An address that is not whitelisted cannot sign in, sees "not on the residents list" and
      receives no e-mail.
- [ ] With e-mail + password switched on in the admin settings, a confirmation code arrives at a
      whitelisted address (check the spam folder). Switched off, no code arrives.
- [ ] Booking and cancelling a reservation sends a push notification (allow notifications first).
- [ ] `/privacy`, `/data-deletion` and `/imprint` show the residents' association.

The Microsoft and Facebook buttons do not work yet; they come in steps 19 and 20.

**Staging is ready.** You can stop here until the app is ready for residents, and use
[Part D](#part-d-daily-work-from-idea-to-production) for daily work.

> A free Supabase project is paused after 7 days without traffic. If staging stops working after a
> break, open the project in the Supabase dashboard and click **Restore project**.

---

## Part C: Production environment

### Step 15. Confirm you are ready

Do not continue until every item is ticked:

- [ ] All features planned for the first release work on staging, and all CI checks on `main` are
      green.
- [ ] The privacy policy, imprint and data-deletion pages are complete (FR-AUTH-006). Facebook
      requires public privacy and data-deletion addresses.
- [ ] The privacy policy and imprint name the residents' association as data controller (OQ-007).
- [ ] The resources in `seed.prod.sql` match the approved values in
      [06-business-rules.md](requirements/06-business-rules.md).
- [ ] The `apply_retention()` database job anonymises reservations older than 12 months instead of
      deleting them (NFR-RET-001). The current version still deletes them.

### Step 16. Choose the production address

- **With a domain:** `<prod>` project → **Custom domains → Set up a custom domain**, enter for example
  `booking.<domain>`, click **Continue** and **Activate domain**. Cloudflare adds the DNS record
  itself. Production `<app>` = `https://booking.<domain>`.
- **Without a domain:** production `<app>` = `https://<prod>.pages.dev`.

### Step 17. Repeat Part B for production

Repeat steps 5–13 with **new** keys and passwords, saved in the `– prod` password entry. Do the
**differences** below; everything else is the same.

| Repeat  | What is different for production                                                                                                                                                                                                                                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Step 5  | Project name `ssb-prod`.                                                                                                                                                                                                                                                                       |
| Step 6  | Add the secrets to the environment **`prod`**. Run **migrate** with branch `main`, target `prod`, then open the run and click **Review deployments → Approve and deploy**.                                                                                                                     |
| Step 7  | New `CRON_SECRET` and new VAPID keys. **Never regenerate the production VAPID keys later**: every existing push subscription would stop working.                                                                                                                                               |
| Step 8  | Only item 4: a new API key named `ssb-prod`. Sender and domain are shared.                                                                                                                                                                                                                     |
| Step 9  | File `ssb-prod-functions.env`; change the file name in the command too. `APP_URL` = production `<app>`, `MAIL_FROM_NAME` = `Shared Space Booking`.                                                                                                                                             |
| Step 10 | Production `<ref>` and the new `CRON_SECRET`. Run **seed** with target `prod` and approve it. **Never run `seed.sql` on production.**                                                                                                                                                          |
| Step 11 | Site URL = production `<app>`. Redirect URL `<app>/auth/callback` **only**: no wildcard, no localhost.                                                                                                                                                                                         |
| Step 12 | Google project `ssb-prod`, app name without "(staging)". Under **Branding** also add the home page `<app>`, the privacy policy `<app>/privacy`, the terms page if any, and the app's domain under **Authorized domains** (`<domain>`, or `<prod>.pages.dev`).                                  |
| Step 13 | Add the variables with the production values to the **`<prod>`** project (both environments if a selector is shown). Then `<prod>` → **Deployments** → latest `prod` deployment → `…` → **Retry deployment**. This turns on login on the public site, so do this repeat **last**. Skip item 3. |

When finished, delete `ssb-dev-functions.env` and `ssb-prod-functions.env` from your computer, or
keep them only in encrypted storage. The password manager holds every value.

**Check:** run step 14 against the production `<app>` with your own address only. Do not invite
residents yet.

### Step 18. Release `main` to production for the first time

The `prod` branch was created in step 3 and may be behind `main`. Follow
[Workflow 5: release](#workflow-5-release-to-production) once so that production runs the same code
as staging.

### Step 19. Microsoft: register the login

1. Open [entra.microsoft.com](https://entra.microsoft.com/) with a Microsoft account. You need an Entra
   tenant; signing up for a free Azure account at [azure.microsoft.com/free](https://azure.microsoft.com/free)
   creates one (it may ask for a card).
2. Left menu **Entra ID → App registrations → New registration** (older menus: **Identity →
   Applications → App registrations**):
   - **Name:** `Shared Space Booking`
   - **Supported account types:** **Accounts in any organizational directory (Any Microsoft Entra ID
     tenant – Multitenant) and personal Microsoft accounts (e.g. Skype, Xbox)**
   - **Redirect URI:** platform **Web**, `https://<prod ref>.supabase.co/auth/v1/callback`

   Click **Register**. Save the **Application (client) ID** from the **Overview** page.

3. **Certificates & secrets → Client secrets → New client secret:** description `ssb-prod`, expiry
   up to 24 months. Copy the **Value** column 🔑 immediately (not the Secret ID); it is shown once.
   Add a calendar reminder one month before it expires.
4. **Token configuration → Add optional claim →** token type **ID**: tick `email`, and `xms_edov` if it
   is listed. Click **Add** and accept the Microsoft Graph permission prompt.
5. **Branding & properties:** home page URL `<app>`, privacy statement URL `<app>/privacy`. Click
   **Save**.
6. In Supabase **Authentication → Sign In / Providers → Azure**: turn it on, paste the client ID and
   the secret value, leave **Azure Tenant URL** empty, and click **Save**.

### Step 20. Facebook: register the login

1. Open [developers.facebook.com](https://developers.facebook.com/), log in with Facebook, and click
   **Get Started** to register as a developer (verify phone/e-mail if asked).
2. **My Apps → Create app:**
   - App name `Shared Space Booking`, contact e-mail = admin mailbox.
   - Use case: **Authenticate and request data from users with Facebook Login**.
   - Business: **I don't want to connect a business portfolio yet** (unless you have one).
   - Click through **Requirements** and **Overview**, then **Create app**.
3. App dashboard → **Use cases** → Facebook Login → **Customize**:
   - **Permissions:** next to **email** click **Add** (`public_profile` is already there).
   - **Settings:** **Valid OAuth Redirect URIs** =
     `https://<prod ref>.supabase.co/auth/v1/callback`. Click **Save changes**.
4. **App settings → Basic:** app domain (`<domain>` or `<prod>.pages.dev`), privacy policy URL
   `<app>/privacy`, user data deletion → **Data deletion instructions URL** `<app>/data-deletion`,
   category (e.g. **Lifestyle**), a 1024 × 1024 px icon, and the contact e-mail. Click **Save
   changes**. Save the **App ID** and **App secret** 🔑 (click **Show**).
5. In Supabase **Authentication → Sign In / Providers → Facebook**, turn it on, paste the App ID and
   App secret, and click **Save**.
6. Left menu **Publish** → **Go live** (bottom right). Until then only people listed under **App
   roles** can sign in. Meta may ask for business verification.

To test Facebook or Microsoft on staging as well, add the staging callback URL
(`https://<dev ref>.supabase.co/auth/v1/callback`) to the same app and enter the same ID and secret
in the `ssb-dev` project.

### Step 21. Cloudflare R2: nightly backups

1. Install `age`, open a **new** PowerShell window, and create the encryption key **outside** the
   repository:

   ```powershell
   winget install FiloSottile.age
   age-keygen -o "$env:USERPROFILE\ssb-backup-key.txt"
   ```

2. The command prints `Public key: age1…`. Save only the part from `age1` as `AGE_RECIPIENT`: one
   lowercase line, copied, not retyped (62 characters; about 2000 for a post-quantum key made with
   `age-keygen -pq`, which starts with `age1pq1`; both work). To print it again later, run
   `age-keygen -y <key file>`. Never put the `AGE-SECRET-KEY-1…` line into GitHub. Store the key file 🔑 in your
   password manager (as an attachment) **and** on an offline medium (USB stick in a safe place), then
   delete it from your computer. **Without it, backups cannot be restored.**
3. In Cloudflare, left menu **Storage & databases → R2 Object Storage**. Activate R2 if asked (the
   free plan may require a card). Click **Create bucket**:
   - **Bucket name:** `ssb-backups`
   - **Location:** **Provide a location hint → Western Europe (WEUR)** or **Eastern Europe (EEUR)**.
     Do **not** choose **Specify jurisdiction → EU**; the backup workflow uses the standard endpoint.
   - **Default storage class:** **Standard**.
4. On the **R2 Object Storage → Overview** page, copy the **Account ID** under **Account Details**.
5. Next to **API Tokens**, click **Manage → Create Account API token**:
   - **Token name:** `ssb-backup`
   - **Permissions:** **Object Read & Write**
   - **Specify bucket(s):** **Apply to specific buckets only** → `ssb-backups`
   - **TTL:** **Forever**

   Click **Create API Token**. Save the **Access Key ID** 🔑 and **Secret Access Key** 🔑; the secret
   is shown once.

6. In GitHub, create the environment `prod-backup`: **Selected branches and tags** → `main`, **no**
   required reviewer (it runs at night). Add these environment secrets:

   | Secret                                     | Value                                 |
   | ------------------------------------------ | ------------------------------------- |
   | `SUPABASE_DB_URL`                          | The **production** value from step 17 |
   | `AGE_RECIPIENT`                            | Public key from item 2                |
   | `R2_ACCOUNT_ID`                            | Item 4                                |
   | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Item 5                                |
   | `R2_BUCKET`                                | `ssb-backups`                         |

7. Run **Actions → backup → Run workflow** on branch `main`.

**Check:** the run is green and the bucket contains three `.sql.gz.age` files under
`daily/<timestamp>/`. Then do one restore drill into `ssb-dev` as described in
[11-backup-dr.md](requirements/11-backup-dr.md).

### Step 22. GitHub: finish protecting the repository

In the repository **Settings**:

1. **Advanced Security:** turn on **Dependabot alerts**, **Dependabot security updates**, **Secret
   Protection** (secret scanning) and **Push protection**. CodeQL already runs from its workflow, so
   leave the default CodeQL setup off.
2. **Actions → General → Workflow permissions:** choose **Read repository contents and packages
   permissions** and untick **Allow GitHub Actions to create and approve pull requests**. Click
   **Save**.
3. **Collaborators and teams:** only people who need write access, all with 2FA.
4. Check that the ruleset from step 4 is **Active** and lists all five status checks.

### Step 23. UptimeRobot: monitoring

1. Sign up at [uptimerobot.com](https://uptimerobot.com/) (plan **Free**) with the admin mailbox as
   alert contact.
2. Click **New monitor** twice, type **HTTP / website monitoring**, interval **5 minutes**:

   | Friendly name  | URL                                                                           |
   | -------------- | ----------------------------------------------------------------------------- |
   | `SSB app`      | `<app>/`                                                                      |
   | `SSB Supabase` | `https://<prod ref>.supabase.co/auth/v1/health?apikey=<prod publishable key>` |

**Check:** both monitors are green. The second also keeps the free production project from being
paused after 7 days without traffic.

Skip Sentry for now: the app has a `VITE_SENTRY_DSN` setting but no Sentry code. When it is added,
use the **EU (Germany)** region and keep PII sending off
([12-privacy-gdpr.md](requirements/12-privacy-gdpr.md)).

### Step 24. Go-live check

Test in a private browser window on a phone and on a desktop:

- [ ] `<app>` loads over HTTPS, and refreshing `/login` still shows the app.
- [ ] [securityheaders.com](https://securityheaders.com/) shows a good result (A or better) for `<app>`.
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
- [ ] After the next release, an open app shows "A new version is available." with "Reload".
- [ ] `select * from cron.job_run_details order by start_time desc limit 10;` shows successful runs.
- [ ] The nightly backup ran and both monitors are green.

After the first production deployment, migrations are **append-only**: remove the pre-go-live
exception from rule 7 in `AGENTS.md`, and never edit a merged migration again. Fix mistakes with a
new migration.

---

## Part D: Daily work: from idea to production

### Branches

| Branch                | Purpose                                 | Deploys to                          | Lifetime     |
| --------------------- | --------------------------------------- | ----------------------------------- | ------------ |
| `prod`                | What residents use                      | `<prod>` project                    | Permanent    |
| `main`                | Next release, always in a working state | Staging site + `ssb-dev` migrations | Permanent    |
| `feat/<short-name>`   | New feature                             | Its own preview site in `<staging>` | Until merged |
| `fix/<short-name>`    | Bug fix for the next release            | Its own preview site in `<staging>` | Until merged |
| `hotfix/<short-name>` | Urgent fix for production               | Its own preview site in `<staging>` | Until merged |
| `chore/…`, `docs/…`   | Tooling, dependencies, documentation    | Its own preview site in `<staging>` | Until merged |

Rules of thumb:

- Never commit directly to `main` or `prod`; the ruleset forbids it anyway.
- One branch = one topic. Keep it small and merge within a few days.
- Commit messages follow Conventional Commits and name the requirement:
  `feat(booking): add waitlist badge [FR-BOOK-006]`.
- Merge feature and fix pull requests with **Squash and merge**. Merge release and hotfix pull
  requests with **Create a merge commit**, so `main` and `prod` share history.

### What deploys where, and how

| Part of the system     | Staging (`ssb-dev`)                                               | Production (`ssb-prod`)                          |
| ---------------------- | ----------------------------------------------------------------- | ------------------------------------------------ |
| Web app (Pages)        | `<staging>` project, automatic on merge to `main`                 | `<prod>` project, automatic on merge to `prod`   |
| Database migrations    | Automatic on merge to `main` (workflow **migrate**)               | Manual: **migrate**, target `prod`, approval     |
| Edge Functions         | Manual: `npx supabase functions deploy … --project-ref <dev ref>` | Manual: same command with `<prod ref>`           |
| Secrets, Auth settings | Manual in the Supabase dashboard                                  | Manual in the Supabase dashboard                 |
| Seed data              | Manual: **seed**, target `staging`                                | Manual: **seed**, target `prod` (once, at setup) |

### Workflow 1: new feature

1. Start from the newest `main`:

   ```powershell
   git switch main
   git pull
   git switch -c feat/booking-notes
   ```

2. Write the requirement first if it is new (`docs/requirements/`, status `Proposed`), then code and
   tests. Run `npm run check` before every push.
3. Push and open a pull request into `main`:

   ```powershell
   git push -u origin feat/booking-notes
   ```

   On GitHub click **Compare & pull request**. In the description list the requirement IDs and how to
   test.

4. Wait for the CI checks. Cloudflare comments with the preview address
   `https://feat-booking-notes.<staging>.pages.dev`. Test there: it uses the staging database.
   If the branch contains a **new migration**, the preview runs against the old schema until the
   migration is merged (see workflow 3).
5. Fix review findings with more commits on the same branch. When everything is green, click
   **Squash and merge** and delete the branch.
6. Within a few minutes staging (`https://<staging>.pages.dev`) shows the feature and
   `ssb-dev` has the new migrations. Test the feature once more on staging.
7. The feature waits on `main` until the next [release](#workflow-5-release-to-production).

### Workflow 2: bug fix (not urgent)

Same as workflow 1 with a `fix/<short-name>` branch, plus:

1. First write a test that reproduces the bug and fails, then fix the code so it passes. Name the
   test with the requirement ID.
2. Verify the fix on the preview, then on staging after the merge.
3. It reaches residents with the next release. If residents cannot wait, use workflow 4 instead.

### Workflow 3: database change (migration)

The web app and the database are deployed in separate steps, so for a short time new code may run
against the old database or the other way round. Make every migration **backward compatible**:

| Change                    | Safe way                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| Add a column or table     | Add it nullable or with a default. Old code ignores it.                                   |
| Rename or remove a column | Two releases: first add the new column and use it; remove the old one in a later release. |
| Change an RPC function    | Keep the old parameters working, or add a new function and remove the old one later.      |

Steps:

1. Create the migration with the `/db-migration` workflow or by hand in `supabase/migrations/`, add a
   pgTAP test, and run `npm run test:db:lite` (and `npm run db:types` if you have Docker).
2. Open the pull request as in workflow 1. CI runs the real database tests.
3. After the merge, the **migrate** workflow applies it to `ssb-dev`. Check that the run is green in
   **Actions**.
4. Production receives it during the release (workflow 5), **before** the web app.

Until go-live the pre-go-live exception in AGENTS.md rule 7 applies: when an existing migration was
rewritten, reset the `ssb-dev` database yourself ([Reset the staging database](#reset-the-staging-database-before-go-live-only)),
then run **migrate** and **seed** again.

### Workflow 4: hotfix (urgent production bug)

Use this only when residents are blocked and `main` already contains unreleased changes you do not
want to release yet. Otherwise, fix on `main` and release normally.

1. Branch from `prod`, not from `main`:

   ```powershell
   git fetch origin
   git switch -c hotfix/login-loop origin/prod
   ```

2. Make the smallest possible fix with a test. Push and open a pull request into **`prod`**
   (change the **base** branch on GitHub).
3. Test on the hotfix preview. Previews use the staging database, which may already be ahead of
   production; keep that in mind for database-related fixes.
4. If the fix contains a migration, run **migrate** with branch `prod`, target `prod`, and
   approve it, before merging.
5. Merge with **Create a merge commit**. Cloudflare deploys production within a few minutes.
6. Bring the fix back into `main` so it is not lost in the next release: open a pull request from
   `prod` into `main` and merge it with **Create a merge commit**.
7. If the hotfix changed an Edge Function, deploy it to production (workflow 6).

### Workflow 5: release to production

Release when staging has been tested and is stable, for example every one or two weeks. Pick a
quiet time (not on a Friday evening).

1. **Freeze:** do not merge into `main` until the release is done.
2. **Test staging** with the go-live checklist items that the release touches (step 24).
3. **Version:** on a branch `chore/release-1.1.0`, run `npm version minor --no-git-tag-version`
   (`patch` for fixes only, `major` for breaking changes), commit, and merge into `main`.
4. **Database first:** in **Actions → migrate → Run workflow**, choose branch `main`, target `prod`,
   and approve. Wait for green. Skip this if the release has no new migration.
5. **Edge Functions:** if `supabase/functions/` changed since the last release, deploy them to
   production (workflow 6).
6. **Release pull request:** on GitHub, **Pull requests → New pull request**, base `prod`,
   compare `main`. Title `release: 1.1.0`. Review the list of commits, wait for green checks, and
   merge with **Create a merge commit**.
7. **Watch:** Cloudflare builds the `prod` branch (`<prod>` → **Deployments** tab, 2–5 minutes). Open
   `<app>` in a private window and do a short smoke test: login, book, cancel. Open apps show "A new
   version is available."
8. **Tag** the release so you can find it later:

   ```powershell
   git fetch origin
   git tag v1.1.0 origin/prod
   git push origin v1.1.0
   ```

   Optionally create a GitHub **Release** from the tag with a short list of changes for the admins.

### Workflow 6: Edge Function change

1. Change the code under `supabase/functions/` in a feature or fix branch and merge it as in
   workflow 1. CI checks it (`edge functions (deno check + lint)`).
2. Deploy to staging and test:

   ```powershell
   npx supabase functions deploy <function-name> --project-ref <dev ref> --no-verify-jwt
   ```

3. Deploy to production during the next release (workflow 5, item 5) with `<prod ref>`.
4. A new secret: add it to both env files and run `npx supabase secrets set …` for each project
   (step 9), staging first.

### Workflow 7: something went wrong in production

| Problem                           | What to do                                                                                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The new web app version is broken | Cloudflare `<prod>` → **Deployments** → previous production deployment → `…` → **Rollback to this deployment**. Takes seconds. Then fix with workflow 4. |
| A migration broke something       | Do **not** edit the migration. Write a new migration that repairs it and release it with workflow 4. Migrations cannot be rolled back automatically.     |
| Data was lost or damaged          | Stop and follow the restore runbook in [11-backup-dr.md](requirements/11-backup-dr.md). Practise it on `ssb-dev` first.                                  |
| E-mails stopped                   | Supabase **Edge Functions → auth-send-email → Logs**, and Brevo **Transactional → Logs**. Often an expired key or IP blocking (step 8).                  |
| Login fails with a redirect error | Supabase **URL Configuration** (step 11) and the provider's redirect URI.                                                                                |

After a rollback, the `prod` branch still contains the broken code. The next merge into
`prod` deploys again, so make sure it contains the fix.

### Best practice summary

- `main` must always be releasable: merge only green, reviewed, tested changes.
- Test every change three times: locally, on its preview, on staging.
- Small pull requests, released often, are safer than big releases.
- Production database first, then Edge Functions, then the web app; every migration backward
  compatible.
- Never test with real residents' data on staging; create test users with your own addresses.
- Never run commands against `ssb-prod` from your computer except deploying Edge Functions and setting
  secrets. Schema changes go through the **migrate** workflow.
- Write down every manual change to a dashboard (Auth settings, secrets) in the release pull request
  so it is repeated on production.

---

## Reference

### Recurring tasks

| When            | Task                                                                            |
| --------------- | ------------------------------------------------------------------------------- |
| Every release   | Workflow 5                                                                      |
| Weekly          | Review and merge Dependabot pull requests (like workflow 2)                     |
| Quarterly       | Restore drill into `ssb-dev` ([11-backup-dr.md](requirements/11-backup-dr.md))  |
| Before expiry   | Renew the Microsoft client secret in Entra and Supabase (at most 24 months)     |
| Yearly          | Renew the domain; review Brevo, Meta and Google app status                      |
| On admin change | Transfer service accounts; rotate all secrets below (new VAPID keys reset push) |

If you change the production address later, update it in: the Pages custom domain, Supabase URL
Configuration, the `APP_URL` Edge Function secret, the Google client and branding, Microsoft branding,
Meta app domains and UptimeRobot.

### Where each secret is stored

Keep a copy of each in the password manager, except the Supabase secret / `service_role` key, which
never leaves Supabase.

| Secret                                     | Stored in                                                         |
| ------------------------------------------ | ----------------------------------------------------------------- |
| `SUPABASE_DB_URL` (contains DB password)   | GitHub environments `staging`, `prod`, `prod-backup`              |
| `SUPERADMIN_EMAIL` (personal data)         | GitHub environments `staging`, `prod`                             |
| Secret / `service_role` API key            | Supabase only (provided to functions automatically)               |
| `CRON_SECRET`                              | Supabase Vault `cron_secret` **and** Edge Function secret (equal) |
| `SEND_EMAIL_HOOK_SECRET`                   | Edge Function secret                                              |
| `BREVO_API_KEY`                            | Edge Function secret                                              |
| `VAPID_PRIVATE_KEY`                        | Edge Function secret                                              |
| Google / Facebook / Microsoft secrets      | Supabase Auth provider settings                                   |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | GitHub environment `prod-backup`                                  |
| `age` private key                          | Password manager and offline medium **only**                      |

Safe to be public: Supabase URL, publishable / `anon` key, VAPID public key, Sentry DSN.

### Reset the staging database (before go-live only)

Use this when **migrate** fails on staging because a migration that was already applied has been
rewritten (pre-go-live exception, AGENTS.md rule 7). Typical error: `column … does not exist` while
applying a newer migration. It deletes all staging data and test users. **Never do this on
`ssb-prod`**; after go-live it is never needed, because migrations are append-only.

1. In Supabase, check the project name at the top of the page: it must be **`ssb-dev`**.
2. **SQL Editor → + → Create a new snippet**, paste the script below and click **Run**. Supabase
   warns about destructive operations; confirm.

   ```sql
   -- STAGING (ssb-dev) ONLY: drops the app schema, its scheduled jobs and the test users.
   select cron.unschedule(jobid) from cron.job;
   delete from auth.users;
   drop schema public cascade;
   create schema public;
   grant usage on schema public to postgres, anon, authenticated, service_role;
   alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;
   alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated, service_role;
   alter default privileges for role postgres in schema public grant all on functions to anon, authenticated, service_role;
   truncate supabase_migrations.schema_migrations;
   ```

   The grants restore Supabase's defaults; the first migration then narrows them. Vault secrets
   (step 10), Edge Functions, Auth settings and hooks are kept.
   If `delete from auth.users` is refused, delete the users under **Authentication → Users** instead.

3. GitHub **Actions → migrate → Run workflow**: branch `main`, target `staging`. Wait for green.
4. GitHub **Actions → seed → Run workflow**: branch `main`, target `staging`.

**Check:** the seed _Summary_ shows `admins: 1`, `resources: 10`, `opening hours: 70`;
`select jobname from cron.job;` returns 5 jobs; you can sign in again with the `SUPERADMIN_EMAIL`
address. Re-allow notifications in the browser, because push subscriptions were deleted.

### Troubleshooting

| Symptom                                                     | Likely cause and fix                                                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **migrate** fails with "password authentication failed"     | Wrong password in `SUPABASE_DB_URL`, or it contains special characters (step 5).                                                             |
| A required status check cannot be selected                  | It has not run yet. Open any pull request, let CI finish, then add it (step 4).                                                              |
| Staging shows the setup notice instead of login             | The `<staging>` variables are missing or the deployment was not retried (step 13).                                                           |
| Google says `redirect_uri_mismatch`                         | The Supabase callback URL in the Google client is wrong (step 12).                                                                           |
| Sign-in from a preview ends on the staging site             | The preview address is missing from the Supabase redirect URLs (step 11).                                                                    |
| No e-mail arrives                                           | Send Email hook not enabled, wrong `SEND_EMAIL_HOOK_SECRET`, or Brevo IP blocking (steps 8, 11).                                             |
| Staging suddenly does not respond                           | The free project is paused after 7 days without traffic: **Restore project** in Supabase.                                                    |
| **migrate** on staging fails with `column … does not exist` | A migration was rewritten after it was applied (pre-go-live). [Reset the staging database](#reset-the-staging-database-before-go-live-only). |
