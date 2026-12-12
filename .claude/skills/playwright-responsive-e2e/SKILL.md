---
name: playwright-responsive-e2e
description: 'Write and debug Playwright end-to-end tests across desktop, Android, iPhone and iPad viewports with axe accessibility scans, geolocation and auth fixtures. Use when adding e2e tests, verifying responsive layout, or fixing flaky browser tests.'
---

# Playwright responsive e2e

## Setup

- Config: `playwright.config.ts` – projects `desktop-chrome`, `pixel-7`, `iphone-14` (WebKit), `ipad`.
- Dev server auto-started (`npm run dev`); base URL `http://localhost:5173`.
- First run: `npx playwright install --with-deps chromium webkit`.

## Writing a spec

```ts
import { test, expect } from './fixtures';

test("[FR-BOOK-001] shows today's availability @a11y", async ({ page, axe }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(
    (await axe.analyze()).violations.filter((v) =>
      ['serious', 'critical'].includes(v.impact ?? ''),
    ),
  ).toEqual([]);
});
```

- Locators: `getByRole`, `getByLabel`, `getByText` – never CSS classes.
- Tag accessibility checks with `@a11y`; run subset: `npm run test:e2e -- --grep @a11y`.
- Layout checks: `expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)` (no horizontal scroll).
- Screenshots for review: `await page.screenshot({ path: 'test-results/<name>-<project>.png', fullPage: true })` (not committed).

## Auth in e2e

- Against local Supabase: sign in seed users via `supabase.auth.signInWithPassword` in a setup project
  (local-only password users are created by `seed.sql`; OAuth is never automated).
- Store state in `e2e/.auth/<user>.json` (git-ignored).

## Debugging flakes

- `npx playwright test --project=iphone-14 --debug`, trace viewer `npx playwright show-trace`.
- Replace waits with web-first assertions; check for animations (`reducedMotion: 'reduce'` is set in config).
