# ADR-0008 – Backups via GitHub Actions to Cloudflare R2

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Supabase Free has no backups/PITR. The repository is public, so backups must never be stored as
artifacts or in git.

## Decision

Nightly GitHub Actions workflow: `supabase db dump` (roles, schema, data) → encrypt with `age`
(public recipient key as secret) → upload to a private Cloudflare R2 bucket via the S3 API →
prune to 30 daily + 12 monthly. Workflow runs in a protected `prod-backup` environment.
Restore runbook and quarterly drill in `docs/requirements/11-backup-dr.md`.

## Consequences

- RPO 24 h. Encryption private key is held offline by the owner (loss = backups unusable).
- The workflow also acts as daily activity for the Supabase project.
