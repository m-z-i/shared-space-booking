# ADR-0002 – Frontend: React + Vite SPA PWA

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Need an installable, responsive, multilingual app hosted for free as static files, developed mostly
by AI agents. SSR/SEO is irrelevant (closed community, login required).

## Decision

- **React 19 + TypeScript (strict) + Vite**, built as a static SPA.
- **Tailwind CSS v4 + shadcn/ui** (Radix) for a modern, accessible design system; lucide-react icons.
- **TanStack Router** (type-safe routes, code splitting) and **TanStack Query** (server state, caching, offline persistence).
- **react-hook-form + zod** for forms and validation; zod schemas shared with Edge Functions where possible.
- **i18next + react-i18next** with ICU plurals; locales hu (default), en, de, fr, es.
- **vite-plugin-pwa** (`injectManifest` strategy) – custom service worker for push handling + Workbox precaching.
- **npm** as package manager (available everywhere without extra tooling).

## Alternatives considered

- SvelteKit – smaller bundles, but less AI training data → lower agent output quality.
- Next.js – SSR not needed; Vercel Hobby plan is non-commercial only.

## Consequences

- Static hosting anywhere; no server runtime to maintain.
- Business logic must not live only in the client (see ADR-0006).
