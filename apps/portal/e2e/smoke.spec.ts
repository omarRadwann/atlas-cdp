/**
 * WHAT   The Stage 1 smoke test: the production build works under /atlas-cdp/ in a real browser.
 * WHY    Only a real browser proves the service worker (mock back end), lazy chunks, the base
 *        path and RTL all work together.
 * TOPIC  End-to-end testing with Playwright; accessibility scan with axe.
 * HOW    Sign in as a viewer, check the role-filtered nav, open a product, switch to Arabic
 *        (dir=rtl), deep-link reload, and run axe on the home page.
 * SEE    apps/portal/playwright.config.ts
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('sign in, navigate, switch to Arabic and reload a deep link', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Sign in to Atlas' })).toBeVisible();
  await page.getByRole('radio', { name: 'Viewer' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();

  const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
  await expect(nav.getByRole('link', { name: 'Customers' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Pipelines' })).toHaveCount(0);

  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await nav.getByRole('link', { name: 'Segments' }).click();
  await expect(page).toHaveURL(/\/atlas-cdp\/segments$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Segments' })).toBeVisible();

  await page.getByRole('button', { name: 'Language' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

  // A reload of a deep link must keep the session and the page (vite preview serves index.html).
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1, name: 'الشرائح' })).toBeVisible();
});
