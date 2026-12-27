# 11 – Backup & Disaster Recovery

Supabase Free has **no automated backups**, so backups are taken by GitHub Actions.

## Backup

| Item       | Value                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| Workflow   | `.github/workflows/backup.yml`                                                                        |
| Schedule   | Daily 02:30 UTC (+ manual `workflow_dispatch`)                                                        |
| Method     | `supabase db dump` (roles, schema, data) via the session pooler connection string                     |
| Encryption | `gzip -9`, then [`age`](https://age-encryption.org) with a public recipient key (private key offline) |
| Storage    | Cloudflare R2 bucket `ssb-backups` (private)                                                          |
| Retention  | 30 daily + 12 monthly (1st of month) – pruned by the workflow                                         |
| Monitoring | Workflow failure → GitHub e-mail to maintainers; admin dashboard shows last backup timestamp          |
| RPO / RTO  | ≤ 24 h / ≤ 4 h                                                                                        |

Secrets required in GitHub (`prod-backup` environment): `SUPABASE_DB_URL`, `AGE_RECIPIENT`,
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.

Backups are **never** uploaded as workflow artifacts or committed (public repository).

## Free-tier guard

R2 has no spending cap: storage above the free 10 GB is billed to the card on file. The workflow
therefore checks the bucket before each upload:

| Bucket size after upload | Result                                                                    |
| ------------------------ | ------------------------------------------------------------------------- |
| ≤ 5 GB                   | Upload                                                                    |
| > 5 GB                   | Upload, with a warning annotation on the run                              |
| > 8 GB                   | **Run fails, nothing is uploaded** (failure e-mail, admin dashboard flag) |

Expected size: 42 sets (30 daily + 12 monthly) of compressed dumps of a database of a few MB, so
well under 1 GB. If the guard trips, the owner either deletes old `monthly/` sets in the R2
dashboard or shortens the retention in the workflow; until then no new backups are taken.

## Restore runbook

1. Download the desired `*.sql.gz.age` files (roles, schema, data) from R2.
2. Decrypt and decompress in Git Bash:
   `age -d -i <private-key.txt> data.sql.gz.age | gunzip > data.sql` (repeat for each file).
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
