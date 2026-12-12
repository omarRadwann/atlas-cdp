/**
 * WHAT   End-to-end test of the Customers feature in a real browser against the production build.
 * WHY    Only a real browser proves the full path: service-worker mock back end, lazy route chunks,
 *        URL state across reloads, virtualized scrolling and Customer 360 Suspense panels.
 * TOPIC  Playwright: user-facing locators, URL assertions, scrolling a virtual list, axe scan.
 * HOW    Sign in as a marketer -> filter by tier -> page 2 -> reload keeps the state -> switch to
 *        infinite mode and scroll until a second cursor page loads -> open a customer ->
 *        flip a consent switch -> go back to the same list -> axe on the list page.
 * SEE    apps/portal/src/features/customers/README.md, apps/portal/e2e/smoke.spec.ts
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('browse, filter, page, scroll and open a Customer 360 profile', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Marketer' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();

  const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
  await nav.getByRole('link', { name: 'Customers' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible();
  const table = page.getByRole('table', { name: 'Customers' });
  await expect(table.getByRole('row')).toHaveCount(51);

  // Filter by tier: the filter goes into the URL.
  await page.getByRole('combobox', { name: 'Tier' }).click();
  await page.getByRole('option', { name: 'Gold' }).click();
  await expect(page).toHaveURL(/tier=gold/);

  // Next page: the page number goes into the URL; a reload keeps both.
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/tier=gold.*page=2|page=2.*tier=gold/);
  await page.reload();
  await expect(page.getByText(/Page 2 of/)).toBeVisible();

  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Infinite mode: scroll the virtualized table until a second cursor page arrives.
  await page.getByRole('button', { name: 'Infinite scroll' }).click();
  await expect(page).toHaveURL(/view=infinite/);
  await expect(page.getByText('Loaded so far: 100. Scroll for more.')).toBeVisible();
  const scrollBox = page.getByRole('region', { name: 'Customers' });
  for (let i = 0; i < 20; i++) {
    await scrollBox.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    if (await page.getByText('Loaded so far: 200. Scroll for more.').isVisible()) break;
    await page.waitForTimeout(200);
  }
  await expect(page.getByText('Loaded so far: 200. Scroll for more.')).toBeVisible();
  // Virtualization: far fewer DOM rows than loaded rows.
  expect(await table.locator('tbody tr').count()).toBeLessThan(100);

  // Open a customer from the list.
  // WHY read the href first: the virtual list recycles rows while it settles, so "the first link"
  // can be a different customer a moment later. A link found by its href stays the same customer.
  // Back to the top first: rows there do not change while later pages load at the bottom.
  await scrollBox.evaluate((el) => {
    el.scrollTop = 0;
  });
  // The row with aria-rowindex 2 is data row 1; once it is drawn, the top of the list has settled.
  const firstRow = table.locator('tbody tr[aria-rowindex="2"]');
  await expect(firstRow).toBeVisible();
  const href = (await firstRow.getByRole('link').getAttribute('href')) ?? '';
  const customerId = href.split('/').pop() ?? '';
  const link = table.locator(`a[href="${href}"]`);
  const name = (await link.textContent()) ?? '';
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/customers/${customerId}$`));
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();

  // Flip a consent switch (optimistic; the mock server accepts it).
  const sms = page.getByRole('region', { name: 'Consent' }).getByRole('switch', { name: 'SMS messages' });
  const before = await sms.getAttribute('aria-checked');
  await sms.click();
  await expect(sms).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');

  // The breadcrumb returns to the same list (mode and filters restored from navigation state).
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Customers' }).click();
  await expect(page).toHaveURL(/view=infinite/);
  await expect(page).toHaveURL(/tier=gold/);
  // Cross-link: the profile opens this customer's identity graph (route owned by that feature).
  await page.goBack();
  await page.getByRole('link', { name: 'Open identity graph' }).click();
  await expect(page).toHaveURL(new RegExp('/identity/' + customerId + '$'));
  await expect(page.getByRole('heading', { level: 1, name: 'Identity graph' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Identity graph of ' + name })).toBeVisible();
});
