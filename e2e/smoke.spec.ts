import { expect, seriousViolations, test } from './fixtures';

// Smoke tests that run without a backend (no VITE_SUPABASE_* env → setup notice).
// Feature e2e tests against local Supabase are added per feature (see playwright-responsive-e2e skill).

test('[FR-PWA-001] app shell renders with landmarks and a manifest @a11y', async ({ page, axe }) => {
  await page.goto('/');

  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest/);
  expect(await seriousViolations(axe)).toEqual([]);
});

test('[NFR-RESP-001] no horizontal scrolling on any device', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('main')).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test('[FR-PROF-002] language can be switched to Hungarian', async ({ page }) => {
  await page.goto('/');

  await page.getByLabel('Language').selectOption('hu');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mit szeretnél lefoglalni?');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hu');
});

test('[FR-AUTH-001] login page offers social and e-mail sign-in @a11y', async ({ page, axe }) => {
  await page.goto('/login');

  for (const provider of ['Google', 'Facebook', 'Microsoft']) {
    await expect(page.getByRole('button', { name: `Continue with ${provider}` })).toBeVisible();
  }
  await expect(page.getByLabel('E-mail address')).toBeVisible();
  expect(await seriousViolations(axe)).toEqual([]);
});
