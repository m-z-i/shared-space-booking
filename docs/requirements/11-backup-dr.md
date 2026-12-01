# 11 – Backup & Disaster Recovery

Supabase Free has **no automated backups**, so backups are taken by GitHub Actions.

## Backup

| Item       | Value                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------- |
| Workflow   | `.github/workflows/backup.yml`                                                                          |
| Schedule   | Daily 02:30 UTC (+ manual `workflow_dispatch`)                                                          |
| Method     | `supabase db dump` (roles, schema, data) via the session pooler connection string                       |
| Encryption | [`age`](https://age-encryption.org) with a public recipient key (private key kept offline by the owner) |
| Storage    | Cloudflare R2 bucket `ssb-backups` (private)                                                            |
| Retention  | 30 daily + 12 monthly (1st of month) – pruned by the workflow                                           |
| Monitoring | Workflow failure → GitHub e-mail to maintainers; admin dashboard shows last backup timestamp            |
| RPO / RTO  | ≤ 24 h / ≤ 4 h                                                                                          |

Secrets required in GitHub (`prod-backup` environment): `SUPABASE_DB_URL`, `AGE_RECIPIENT`,
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.

Backups are **never** uploaded as workflow artifacts or committed (public repository).

## Restore runbook

1. Download the desired `*.sql.age` files (roles, schema, data) from R2.
2. Decrypt: `age -d -i <private-key.txt> -o data.sql data.sql.age` (repeat for each file).
3. Create a fresh Supabase project (or reset the target – **destructive, needs owner approval**).
4. Restore: `psql "$TARGET_DB_URL" -f roles.sql -f schema.sql -c 'SET session_replication_role = replica' -f data.sql`.
5. Re-configure Auth providers, SMTP, Edge Function secrets, pg_cron jobs (see setup guide).
6. Point Cloudflare Pages env vars to the new project; deploy.
7. Smoke test: login, view availability, create and cancel a reservation.

## Restore drill

Quarterly, restore the latest backup into the **dev** project and run the smoke test. Record date
and duration below.

| Date | Backup used | Duration | Result | By  |
| ---- | ----------- | -------- | ------ | --- |
|      |             |          |        |     |
