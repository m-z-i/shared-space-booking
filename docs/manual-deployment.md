# Manual deployment: publish the app skeleton first

## 1. Register only what you need

| Where                                             | What to do now                                                                                                                                                                                  |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [GitHub](https://github.com/)                     | Sign in with an account that can authorize Cloudflare for `m-z-i/shared-space-booking`. If you are deploying a fork, select that repository instead.                                            |
| [Cloudflare](https://dash.cloudflare.com/sign-up) | Create a free account or sign in, then create a **Cloudflare Pages** project with Git integration. The included HTTPS `pages.dev` address is enough; no domain purchase or DNS setup is needed. |

You do **not** need Supabase, OAuth registrations, Brevo, push keys, backups, or Docker to show the
skeleton. The site is public at this stage and does not contain resident data or working bookings.

## 2. Create the Cloudflare Pages project

1. In Cloudflare, open **Workers & Pages → Create application**. Choose **Get started** or
   **Continue to Pages**, then **Import an existing Git repository**. Choose **Pages**, not a Worker.
2. Choose **GitHub** and authorize the Cloudflare GitHub app. If offered a repository selection,
   grant access only to the repository you will deploy. Select it and click **Begin setup**.
3. Enter these settings:

   | Field                      | Value                                                    |
   | -------------------------- | -------------------------------------------------------- |
   | Project name               | `shared-space-booking`, or another available name        |
   | Production branch          | `main`                                                   |
   | Framework preset           | None                                                     |
   | Root directory             | Leave blank (repository root)                            |
   | Build command              | `npm run build`                                          |
   | Build output directory     | `dist`                                                   |
   | Build environment variable | None: `.node-version` in the repository pins Node 24     |
   | App environment variables  | Leave all `VITE_*` variables unset for this first deploy |

4. Click **Save and Deploy**. After the build succeeds, open the production URL shown under
   **Deployments**, usually `https://<project>.pages.dev/`. Here, “production” means the Pages build
   from `main`; it does not mean the resident service is ready.

If the repository is missing from the picker, check the Cloudflare app's repository access in GitHub
and request approval from the repository owner if needed. If the build fails, open the deployment
log and check the first error, the Node version, and the build/output settings above.
See [Cloudflare's Pages Git integration guide](https://developers.cloudflare.com/pages/get-started/git-integration/).

## 3. Verify the first deployment

- In a private browser window, open the HTTPS URL at `/`. Confirm the app header, language switcher,
  and booking heading appear. Switch languages and confirm the text changes.
- Confirm the setup notice appears below the heading. It is expected: the notice mentions `.env.local`
  for local development, but hosted settings go in the Pages dashboard. The home page should not
  redirect to login while both Supabase variables are unset.
- Refresh the page. It should still render rather than show a blank page or a hosting error.

Stop here if you only need a URL people can open to see the skeleton.

## 4. Later: connect a test backend without changing the public skeleton

1. Sign in at [Supabase](https://supabase.com/dashboard) and create a **dev** project in an EU
   region. Use test data only. Do not create or connect a production database just for this preview.
2. In GitHub, open **Settings → Environments → dev** (create it if needed). Add an environment
   secret named `SUPABASE_DB_URL` containing the dev database connection string with its password.
   For the hosted runner, use the **Session pooler** connection string shown under **Connect** in
   Supabase. In GitHub **Actions → migrate → Run workflow**, select branch `main` and target `dev`.
   Confirm both migration steps succeeded before configuring sign-in.
3. Open a pull request from a branch in the connected repository to get a Pages preview. In
   Supabase **Authentication → URL Configuration**, set the dev **Site URL** and add the exact
   preview branch alias URL ending in `/` to **Redirect URLs**. Use the same alias for testing
   so updated deployments keep the same sign-in return URL.
4. In Cloudflare **Pages project → Settings → Variables and Secrets**, set **Preview** variables
   `VITE_SUPABASE_URL` (the dev Project URL) and `VITE_SUPABASE_ANON_KEY` (the dev publishable or
   legacy `anon` key, despite the variable name). Leave **Production** unchanged. Redeploy the
   preview branch: these settings are embedded at build time. Never put a database connection
   string, secret key, or `service_role` key in a `VITE_*` variable.
5. In a private window, the rebuilt preview should redirect `/` to `/login`; reloading `/login`
   should still show the app. This confirms the frontend is configured, not that sign-in works.
   Before signing in, configure the auth hooks, an enabled provider and a whitelisted test account
   per [production-setup.md](production-setup.md) steps 6–11. Pages preview URLs
   are public by default; use [preview access controls](https://developers.cloudflare.com/pages/configuration/preview-deployments/#customize-preview-deployments-access)
   if only your team should see them.

When ready for resident use, follow [production-setup.md](production-setup.md) for the separate
production project, provider registrations, notifications and backups.
