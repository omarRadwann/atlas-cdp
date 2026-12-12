/**
 * WHAT   End-to-end test of the live dashboard in a real browser against the production build:
 *        the MSW WebSocket mock streams events, the feed fills, naive mode and pause work,
 *        a dropped connection reconnects and resyncs, and axe finds no violations.
 * WHY    Only a real browser runs the real pieces together: the service worker, MSW's
 *        WebSocket interception, requestAnimationFrame batching and the ECharts canvas.
 * TOPIC  End-to-end testing with Playwright; testing live UIs with auto-waiting assertions;
 *        accessibility scans with axe.
 * HOW    Sign in as an analyst, open /live, wait for the feed to show events, check that the
 *        history reports "points in vs drawn", flip naive mode (URL changes), pause and
 *        resume (catch-up note), drop the connection (reconnect, then resync note), switch to
 *        Arabic (dir=rtl) and scan the page with axe; finally open a customer from an event.
 * TRADE-OFF  Live data makes exact numbers untestable; we assert on states and on patterns
 *        ("Showing N events" with N > 0), not on values.
 * SEE    apps/portal/e2e/smoke.spec.ts, apps/portal/src/features/live-dashboard/README.md
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('live dashboard streams, pauses, reconnects and passes axe', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Analyst' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();

  const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
  await nav.getByRole('link', { name: 'Live dashboard' }).click();
  await expect(page).toHaveURL(/\/atlas-cdp\/live$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Live dashboard' })).toBeVisible();

  // Events arrive over the mocked WebSocket and reach the virtualized feed.
  await expect(page.getByText(/Newest first\. Showing [1-9][\d,]* events\./)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('region', { name: 'Live events' }).getByRole('listitem').first()).toBeVisible();

  // History: raw points are downsampled with LTTB.
  await expect(page.getByText(/Points in: 3,600 · points drawn: \d+/)).toBeVisible();

  // The meter measures in this browser.
  await expect(page.getByText('Frames per second')).toBeVisible();

  // Naive mode is URL state.
  await page.getByRole('switch', { name: 'Naive mode' }).click();
  await expect(page).toHaveURL(/naive=1/);
  await page.getByRole('switch', { name: 'Naive mode' }).click();
  await expect(page).not.toHaveURL(/naive=1/);

  // Pause holds the views; resume catches up.
  await page.getByRole('button', { name: 'Pause dashboard' }).click();
  await expect(page.getByText(/Dashboard paused/)).toBeVisible();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Resume dashboard' }).click();
  await expect(page.getByText(/Caught up on [\d,]+ events/)).toBeVisible();

  // Drop the connection: the client reconnects with backoff and resyncs from a snapshot.
  await page.getByRole('button', { name: 'Drop connection' }).click();
  await expect(page.getByText(/Resynced from a server snapshot/)).toBeVisible({ timeout: 20_000 });

  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Arabic flips the layout; the page keeps working.
  await page.getByRole('button', { name: 'Language' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1, name: 'لوحة المتابعة المباشرة' })).toBeVisible();
  await page.getByRole('button', { name: 'اللغة' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  // Cross-link: an event opens its customer's 360 page. Pause first, so the row stays put.
  await page.getByRole('button', { name: 'Pause feed' }).click();
  const eventLink = page.getByRole('region', { name: 'Live events' }).getByRole('link').first();
  const customerId = /customer (cus_\d{6})$/.exec((await eventLink.textContent()) ?? '')?.[1] ?? '';
  expect(customerId).toMatch(/^cus_\d{6}$/);
  await eventLink.click();
  await expect(page).toHaveURL(new RegExp(`/customers/${customerId}$`));
  await expect(page.getByRole('region', { name: 'Customer 360' })).toBeVisible();
});
