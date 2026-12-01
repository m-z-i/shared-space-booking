---
description: 'Testing conventions for Vitest unit/component tests and Playwright e2e tests, including requirement-ID naming, MSW, axe and viewport matrix. Use when writing or editing tests.'
applyTo: '**/*.{test,spec}.{ts,tsx}'
---

# Testing conventions

## Naming & traceability

- Test titles start with the requirement ID: `it('[FR-BOOK-002] rejects a slot that was just taken', …)`.
  `npm run trace` scans for these IDs to report coverage of requirements.
- One behaviour per test; Arrange–Act–Assert.

## Unit & component (Vitest + Testing Library)

- Files next to the code: `model.test.ts`, `BookingCard.test.tsx`.
- Query by role/label/text (`getByRole('button', { name: … })`), never by class or test id unless unavoidable.
- Use `userEvent` (not `fireEvent`).
- Network: mock Supabase HTTP with MSW handlers in `src/test/msw/`; do not mock `supabase-js` internals.
- Render with `renderWithProviders()` from `src/test/render.tsx` (QueryClient; i18n is initialised in English by `src/test/setup.ts`).
- Time: `vi.useFakeTimers()` + `vi.setSystemTime()`; timezone fixed to `Europe/Budapest` in `vitest.config`.
- Pure logic in `model.ts` should reach ≥ 80 % coverage.

## E2E (Playwright)

- Specs in `e2e/*.spec.ts`; run on projects Desktop Chrome, Pixel 7, iPhone 14 (WebKit), iPad.
- Each page-level spec includes an axe scan (`@axe-core/playwright`) – no serious/critical violations.
- Use role-based locators and web-first assertions (`await expect(locator).toBeVisible()`); no fixed `waitForTimeout`.
- Geolocation: `context.grantPermissions(['geolocation'])` + `context.setGeolocation({ latitude, longitude })` with fake coordinates.

## Database (pgTAP)

- See `.github/instructions/database.instructions.md`.

## Never

- Never skip/`only` tests in committed code. Never weaken an assertion to make a test pass – fix the code or ask.
