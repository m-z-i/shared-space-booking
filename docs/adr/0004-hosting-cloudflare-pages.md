# ADR-0004 – Hosting: Cloudflare Pages

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

The SPA needs free, fast, HTTPS hosting with preview deployments and custom security headers.

## Decision

Host on **Cloudflare Pages** via Git integration: `main` → production, PRs → preview URLs.
Build command `npm run build`, output `dist/`. Security headers and SPA fallback configured via
`public/_headers` and `public/_redirects`.

## Alternatives considered

- Vercel Hobby – non-commercial use only, bandwidth limits.
- Netlify Free – 100 GB bandwidth / 300 build minutes; fine but fewer free extras.
- GitHub Pages – no custom headers (CSP), no preview deployments.

## Consequences

- Unlimited bandwidth; R2 in the same account for backups.
- Build-time env vars (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`) configured per environment in Cloudflare.
