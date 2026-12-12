# Shared Space Booking

A free-to-host Progressive Web App for the residents of a 200-apartment complex to reserve shared
amenities – 2 fitness bicycles, 2 treadmills, 1 elliptical trainer, the gym space (max. 5 people),
the common relax room, the sauna and the garden BBQ – with location-based check-in, push/e-mail
notifications, an admin area and 5 UI languages (hu, en, de, fr, es).

> Status: **foundation** – requirements, architecture decisions, AI agent harness, database schema
> with business rules + tests, app skeleton and CI. Feature UI is built next (see the roadmap).

## Documentation

| What                                                  | Where                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------- |
| Requirements (FR / NFR / BR), open questions, roadmap | [docs/requirements](docs/requirements/README.md)           |
| Architecture decision records                         | [docs/adr](docs/adr/0001-record-architecture-decisions.md) |
| Instructions for AI agents                            | [AGENTS.md](AGENTS.md)                                     |

## Tech stack (all free tiers)

| Layer         | Choice                                                                                                    |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| Frontend      | React 19, TypeScript, Vite, Tailwind CSS v4, shadcn/ui, TanStack Router & Query, i18next, vite-plugin-pwa |
| Backend       | Supabase (Postgres + RLS, Auth, Edge Functions, pg_cron)                                                  |
| Hosting       | Cloudflare Pages (+ R2 for backups)                                                                       |
| E-mail / push | Brevo (300 e-mails/day), Web Push (VAPID)                                                                 |
| CI            | GitHub Actions, CodeQL, Dependabot                                                                        |

Free-tier capacity analysis: [08-architecture-hosting.md](docs/requirements/08-architecture-hosting.md#free-tier-capacity).

## Getting started

Prerequisites: Node.js ≥ 22, npm. Docker is optional (needed only for the full local Supabase stack).

```bash
npm ci
npm run check          # lint, types, unit tests, DB tests (PGlite), i18n
npm run dev            # http://localhost:5173 – shows a setup hint until Supabase is configured
```

With Docker, run the full backend locally:

```bash
npm run db:start       # starts Supabase, applies migrations + seed (fake users, password: password123)
npx supabase status    # copy API URL + anon key into .env.local (see .env.example)
npm run test:db        # pgTAP tests against the real stack
```

## Subscription-agnostic AI harness

Use **GitHub Copilot** or **Claude Code**, in VS Code or their native CLIs, with your own subscription.
Choose and authenticate the client yourself; the repository does not route requests between
subscriptions, require an AI API key, pin a model, or share credentials or conversation history.
No application runtime depends on an AI subscription.

| Piece                | Authoritative source                           | Portable/native integration                                                         |
| -------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| Always-on rules      | [AGENTS.md](AGENTS.md)                         | Copilot reads it; [CLAUDE.md](CLAUDE.md) imports it for Claude                      |
| Scoped rules         | [.github/instructions/](.github/instructions/) | Generated Claude `paths` rules in [.claude/rules/](.claude/rules/)                  |
| Six specialist roles | [.github/agents/](.github/agents/)             | Generated native agents in [.claude/agents/](.claude/agents/)                       |
| Eight workflows      | [.github/prompts/](.github/prompts/)           | Generated, explicitly invoked workflow skills in [.claude/skills/](.claude/skills/) |
| Seven domain skills  | [.claude/skills/](.claude/skills/)             | One shared copy, discovered by both clients, including SQL template assets          |
| Hooks                | [.claude/settings.json](.claude/settings.json) | One shared configuration using [scripts/hooks/](scripts/hooks/)                     |
| MCP                  | [.mcp.json](.mcp.json)                         | Playwright (isolated), Context7 and read-only dev Supabase                          |

Typical flow: describe a need → **requirements-analyst** writes FR/BR → **architect** plans →
owner approves → **implementer** builds test-first → **test-engineer** fills gaps → **reviewer** reviews.
The **ux-reviewer** checks the local app. Copilot handoff buttons remain available where supported;
Claude agents return equivalent suggested next steps for the caller to dispatch after approval.
Generated agents retain the source `.agent.md` filenames: Copilot also discovers Claude agents,
so matching filenames let its native `.github/agents/` definitions take precedence without duplicate roles.

### Developer setup

1. Run `npm ci`. Use current stable clients: VS Code with the GitHub Copilot extension or the
   Anthropic Claude Code extension; optionally install the native `copilot` or `claude` CLI.
   Sign in using your subscription. A VS Code `copilot` shim is not an installed Copilot CLI.
2. Trust this repository and enable workspace hooks according to your client/organization policy.
   Use the **Copilot harness/session target**, not the deprecated VS Code Local harness.
   Do not select a Claude model in Copilot expecting it to use your separate Claude subscription.
3. Set `SUPABASE_DEV_PROJECT_REF` to your **dev** project reference in the environment of the process
   launching the client. Do not set a production project reference. For PowerShell:
   ```powershell
   $env:SUPABASE_DEV_PROJECT_REF = 'your-dev-project-ref'
   copilot
   # Alternatively: claude
   ```
   For POSIX shells: `export SUPABASE_DEV_PROJECT_REF='your-dev-project-ref'`, then launch your client.
   For VS Code, fully restart it from that environment; setting a variable in an already-running
   integrated terminal does not update the extension host. No hook or helper reads an `.env` file.
4. Approve MCP servers and complete their authentication separately in each client. Supabase
   authentication is not part of your AI subscription. A missing project reference must be configured
   before using Supabase; never fall back to an unscoped or production connection.
   Playwright uses a Node launcher to handle Windows `npx.cmd` and POSIX `npx`, retains `--isolated`,
   and may need a first-run download and network access.
5. Run `npm run harness:check` and start a fresh agent session. Claude imports the root rules without
   relying on optional native AGENTS.md discovery. Other customizations require current client support.

Examples in either client:

```text
/new-feature FR-BOOK-002
/add-requirement Describe the new need
/ui-review /
Use the architect agent to plan a change; wait for my approval.
```

Workflow skills dispatch the same specialist role and convert prompt inputs to `$ARGUMENTS`.
Copilot's original prompt files are retained for editor compatibility; CLI workflows use the shared
skills. Domain skills remain available on demand without automatic invocation of implementation or
release workflows.

### Compatibility and verification

| Capability                           | Copilot VS Code / CLI                            | Claude Code VS Code / CLI                                  |
| ------------------------------------ | ------------------------------------------------ | ---------------------------------------------------------- |
| Root rules, scoped rules, six roles  | Native Copilot definitions                       | Root import and generated native definitions               |
| Eight workflows, seven domain skills | Shared skills; editor prompt files also retained | Shared skills                                              |
| Agent handoffs                       | Buttons where supported                          | Suggested next steps; caller dispatches after approval     |
| Guard, format-on-edit, stop gate     | Shared settings; documented top-level responses  | Same settings; documented Claude response envelopes        |
| MCP                                  | Portable root configuration                      | Same root configuration; separate approvals/authentication |

Both clients can discover `.claude/settings.json`; **do not add duplicate hook registrations** in
`.github/hooks/` or Copilot settings. Hook scripts emit one JSON object containing the documented
fields for both clients. The formatter reports failures as additional context; the stop gate blocks
completion once per stop cycle. Missing dependencies and malformed hook input are reported explicitly.
User/organization hooks are outside this repository's control: inspect them for duplicate commands.

Instructions, role constraints and hooks are defense in depth, not a complete security boundary.
Disabled hooks, organization restrictions, runtime timeouts and noninteractive permission handling
can change behavior. Copilot documents fail-open hook timeouts; `ask` is not an approval in unattended
mode. Do not disable client permission controls. Cloud agents and the deprecated Local harness are
not compatibility targets of this setup.

Automated verification:

```text
npm run harness:check
npx vitest run scripts/harness.test.mjs scripts/hooks/hooks.test.mjs
npm run check
```

`harness:check` is also required in CI. Tests verify generation, capability mapping, input conversion,
links/assets, unique discovery sources, hook decisions, failures, Windows paths and stop-loop protection.
They do not prove a client's loader executed a hook.

Before relying on a new client/version, smoke-test a fresh session:

- Confirm the root/scoped instructions and all six agents are discoverable.
- Confirm the eight workflows and seven domain skills, with no duplicate domain skills.
- Ask for an architect plan and confirm no implementation starts without approval.
- In a disposable checkout, make a harmless Markdown edit and verify one formatter execution.
- Test a forbidden operation using hook JSON fixtures, **never by performing a real destructive command**.
- Verify the stop gate's block/continuation behavior using the focused tests.
- Connect each MCP server and make a harmless tool call; confirm Supabase is scoped to dev/read-only.

Client smoke tests are a separate requirement: report them as not run when the actual clients,
subscriptions, MCP authentication or network access are unavailable.

### Harness contributor checklist

**All new harness content must remain subscription-agnostic.**

- [ ] Author the content once in the source location above; do not hand-edit generated adapters.
- [ ] Add both native adapters when a capability needs client-specific syntax. Extend the generator
      and contract tests instead of silently dropping unsupported metadata or tools.
- [ ] Keep shared skills portable: no provider model IDs, API billing requirements, client-only
      variables, dynamic shell injection or permission bypasses.
- [ ] Preserve equivalent role restrictions, approval boundaries and safeguards in both clients.
- [ ] Keep one discoverable skill copy and one repository hook source; preserve relative asset links.
- [ ] Run `npm run harness:generate` and commit the generated adapters alongside their sources.
- [ ] Run `npm run harness:check`, focused tests and `npm run check`; record exact results.
- [ ] Smoke-test changed runtime integrations in both clients, or explicitly document what remains
      unverified. Never equate valid configuration or fixture tests with successful live discovery.

The checker rejects unsupported metadata/capabilities, missing or stale adapters, unexpected generated
files, conflicting discovery sources and broken local references. Removing an authored definition
removes only its marked generated adapters during regeneration, never handwritten content.

Format references: [Copilot customizations](https://docs.github.com/en/copilot/reference/customization-cheat-sheet),
[Copilot hooks](https://docs.github.com/en/copilot/reference/hooks-reference),
[Claude memory/rules](https://code.claude.com/docs/en/memory),
[Claude agents](https://code.claude.com/docs/en/sub-agents),
[Claude skills](https://code.claude.com/docs/en/skills), and
[portable MCP](https://code.visualstudio.com/docs/agents/reference/mcp-configuration).

## Production setup (owner checklist)

1. **Supabase** – create `dev` and `prod` projects (EU region). In each:
   - Auth → Providers: enable Google, Facebook, Azure (Microsoft, tenant `common`) and Email.
   - Auth → Hooks: _Custom Access Token_ → `public.custom_access_token_hook`; _Send Email_ → Edge
     Function `auth-send-email` (copy the hook secret).
   - Auth → URL configuration: site URL = the Cloudflare Pages URL.
   - Vault: `dispatch_url` (= `https://<ref>.supabase.co/functions/v1/dispatch-notifications`) and
     `cron_secret` (random string, same as Edge secret `CRON_SECRET`).
   - Edge Function secrets from `supabase/functions/.env.example`; deploy both functions.
   - Bootstrap the first admin (FR-WL-005) in the SQL editor – never commit real addresses:
     `insert into public.allowed_emails (email, role) values ('you@example.org', 'admin');`
   - Set the real complex location: `update public.settings set geofence_lat = …, geofence_lng = …;`
2. **OAuth apps** – Google Cloud, Meta for Developers and Microsoft Entra app registrations with the
   Supabase callback URL; Meta and Microsoft need the in-app privacy policy and data-deletion URLs.
3. **Brevo** – verify the sender address/domain and create an API key (`BREVO_API_KEY`).
4. **Web Push** – `npx web-push generate-vapid-keys`; public key → `VITE_VAPID_PUBLIC_KEY`
   (Cloudflare), private key → Supabase secret `VAPID_PRIVATE_KEY`.
5. **Cloudflare Pages** – connect the GitHub repo, build command `npm run build`, output `dist`, set
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY` per environment.
6. **Backups** – create a private R2 bucket + API token, an `age` key pair (keep the private key
   offline), and the `prod-backup` GitHub environment secrets listed in `.github/workflows/backup.yml`.
7. **GitHub** – environments `dev`, `prod` (required reviewers) with `SUPABASE_DB_URL`; enable secret
   scanning + push protection and branch protection on `main` (CI required).
8. **Monitoring** – UptimeRobot HTTP monitor on the app (also keeps the free Supabase project awake).

## License

[MIT](LICENSE)
