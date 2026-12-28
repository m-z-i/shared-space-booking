---
name: backup-restore
description: 'Database backup and restore procedures: nightly encrypted pg dump to Cloudflare R2 via GitHub Actions, age encryption, retention pruning, restore runbook and drills. Use when changing the backup workflow, investigating a failed backup, or restoring data.'
---

# Backup & restore

## Facts

- Workflow: `.github/workflows/backup.yml` (cron 02:30 UTC + manual), environment `prod-backup`.
- Dump: `supabase db dump --db-url "$SUPABASE_DB_URL"` three times (`--role-only`, schema, `--use-copy --data-only`).
- Compression + encryption: `gzip -9 | age -r "$AGE_RECIPIENT"` → `*.sql.gz.age`; private key is **offline with the owner** – agents never see it.
- Storage: R2 via `aws s3 cp --endpoint-url https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com`.
- Free-tier guard: before upload the run fails if the bucket would exceed `BACKUP_MAX_BYTES` (8 GB of the free 10 GB; R2 has no spending cap). Never raise it above the free tier.
- Retention: keep 30 newest `daily/` and 12 newest `monthly/` prefixes (listed with `s3api list-objects-v2`, which exits 0 on an empty prefix).
- Runbook: `docs/requirements/11-backup-dr.md`.

## Safety rules for agents

- Never print secrets or dump contents in logs; never upload dumps as artifacts (public repo).
- Restores to any remote database are **destructive** – prepare commands, but the owner executes them.
- Test workflow changes with `workflow_dispatch` against the **staging** project first: create a temporary `staging-backup` environment with the staging secrets (only `prod-backup` exists permanently).

## Verifying a backup locally (owner)

```
aws s3 ls s3://$R2_BUCKET/daily/ --endpoint-url …
age -d -i key.txt data.sql.gz.age | gunzip > data.sql
npm run db:start && psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f schema.sql -f data.sql
```
