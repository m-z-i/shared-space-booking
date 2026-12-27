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

// Signed in, the language is changed on the profile page; the login screen keeps a selector.
test('[FR-PROF-002] language can be switched to Hungarian on the login screen', async ({ page }) => {
  await page.goto('/login');

  await page.getByLabel('Language').selectOption('hu');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Üdv!');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hu');
});

test('[FR-AUTH-001] login page offers the three providers @a11y', async ({ page, axe }) => {
  await page.goto('/login');

  for (const provider of ['Google', 'Facebook', 'Microsoft']) {
    await expect(page.getByRole('button', { name: `Continue with ${provider}` })).toBeVisible();
  }
  await expect(page.getByRole('textbox')).toHaveCount(0);
  expect(await seriousViolations(axe)).toEqual([]);
});

// The legal texts are a lazily loaded i18n namespace (NFR-PERF-002); they must load per language.
test('[FR-AUTH-008] terms of use load on demand and follow the language', async ({ page }) => {
  await page.goto('/terms');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Terms of use');

  await page.getByLabel('Language').selectOption('hu');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Felhasználási feltételek');
});
