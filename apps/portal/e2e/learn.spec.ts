/**
 * WHAT   End-to-end test for the Learn hub in a real browser (production build).
 * WHY    Lessons use real browser behaviour that jsdom cannot show: time slicing, lazy demo
 *        chunks (React Flow), localStorage across reloads, and layout in RTL.
 * TOPIC  Playwright; accessibility scan with axe; persistence across reloads.
 * HOW    Sign in as a viewer, open Learn, search with ?q=, open a lesson, use its demo, mark it
 *        done, reload (progress persists), open a lazily loaded React Flow demo, switch to Arabic,
 *        and run axe on the lesson page.
 * SEE    apps/portal/e2e/smoke.spec.ts, apps/portal/src/features/learn/README.md
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Viewer' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('navigation', { name: 'Main navigation' }).first().getByRole('link', { name: 'Learn' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible();
});

test('search, open a lesson, use the demo, mark it done and keep it after reload', async ({ page }) => {
  await page.getByRole('searchbox', { name: 'Search lessons' }).fill('render vs commit');
  await expect(page).toHaveURL(/\/learn\?q=render/);
  await page
    .getByRole('region', { name: 'Learn' })
    .getByRole('link', { name: /Render vs commit/ })
    .click();

  await expect(page).toHaveURL(/\/atlas-cdp\/learn\/react-internals\/render-vs-commit$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Render vs commit' })).toBeFocused();

  await page.getByRole('button', { name: 'setCount(count + 1)' }).click();
  await expect(page.getByText(/^ShowsCount:/)).toContainText('1');

  await page.getByRole('button', { name: 'Mark as done' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'true');

  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test('a React Flow demo loads lazily and the Arabic layout is right-to-left', async ({ page }) => {
  await page.goto('./learn/react-flow/controlled-flow');
  await expect(page.getByRole('heading', { level: 1, name: /controlled/i })).toBeVisible();
  // The canvas comes from a separate chunk, loaded only when this demo renders.
  await expect(page.locator('.react-flow').first()).toBeVisible();

  await page.getByRole('button', { name: 'Language' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByText('نص الدروس والعروض باللغة الإنجليزية.')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'مسارات الدروس' })).toBeVisible();
});
