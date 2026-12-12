/**
 * WHAT   End-to-end test of the Segments feature in a real browser against the production build.
 * WHY    Only a real browser proves the full path: service-worker mock back end with real latency,
 *        lazy route chunks, Radix popups (Select, Combobox, Popover), the slow debounced estimate,
 *        the 409 conflict dialog and the Arabic right-to-left layout.
 * TOPIC  Playwright: user-facing locators, waiting for slow requests, keyboard flows, axe scans.
 * HOW    Sign in as a marketer -> Segments -> New segment -> wizard (details, rules with a
 *        nested group built by keyboard, schedule, review with estimate and preview) -> create ->
 *        the builder opens -> a teammate edit then a save gives a 409 -> keep mine ->
 *        axe on the builder -> switch to Arabic and check the page is RTL.
 * TRADE-OFF  One long journey instead of many small tests: slower to debug, but it is how a
 *        user moves through the feature and it signs in only once.
 * SAY IT "E2E tests check the journey; unit and integration tests check the details."
 * SEE    apps/portal/src/features/segments/README.md, apps/portal/e2e/smoke.spec.ts
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('create a segment with the wizard, see its estimate, and resolve a save conflict', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Marketer' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();

  const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
  await nav.getByRole('link', { name: 'Segments' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Segments' })).toBeVisible();
  await expect(page.getByRole('table', { name: 'Saved segments' }).getByRole('link')).not.toHaveCount(0);

  // --- Wizard: details --------------------------------------------------------------------
  await page.getByRole('link', { name: 'New segment' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Create segment' })).toBeVisible();
  await page.getByRole('textbox', { name: /Name/ }).fill('E2E gold fans');
  await page.getByRole('button', { name: 'Next' }).click();

  // --- Wizard: rules (one rule, then a nested group, all by keyboard) -----------------------
  await expect(page.getByRole('heading', { level: 2, name: /Step 2 of 4/ })).toBeFocused();
  await page.getByRole('button', { name: 'Add rule' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('combobox', { name: 'Field for rule 1' })).toBeFocused();
  const firstValues = page.getByRole('button', { name: 'Values for City: Choose values' });
  await firstValues.click();
  await page.getByRole('checkbox', { name: 'Dubai' }).check();
  await page.keyboard.press('Escape');
  // Wait for the popover to close; otherwise the next Enter can land inside it.
  await expect(page.getByRole('button', { name: 'Values for City: Dubai' })).toHaveAttribute('aria-expanded', 'false');

  await page.getByRole('button', { name: 'Add group' }).last().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Rule group, level 2' })).toBeVisible();
  const nested = page.getByRole('region', { name: 'Rule group, level 2' });
  await nested.getByRole('button', { name: /Values for City/ }).click();
  await page.getByRole('checkbox', { name: 'Abu Dhabi' }).check();
  await page.keyboard.press('Escape');
  await expect(nested.getByRole('button', { name: 'Values for City: Abu Dhabi' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  // WHY: a customer lives in one city, so "Dubai AND Abu Dhabi" matches nobody. Switch the top
  // group to OR so the review step has a real audience and a non-empty preview list.
  await page.getByRole('combobox', { name: 'Match (Rule group, level 1)' }).click();
  await page.getByRole('option', { name: 'Any of these rules (OR)' }).click();
  await page.getByRole('button', { name: 'Next' }).click();

  // --- Wizard: schedule, then review --------------------------------------------------------
  await expect(page.getByRole('heading', { level: 2, name: /Step 3 of 4/ })).toBeVisible();
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { level: 2, name: /Step 4 of 4/ })).toBeVisible();
  await expect(page.getByTestId('review-summary')).toContainText('Dubai');
  // The estimate is slow on purpose (about a second extra); wait for a settled number.
  await expect(page.getByTestId('estimate-value')).toContainText('customers', { timeout: 15_000 });
  await expect(page.getByRole('region', { name: 'Preview of matching customers' })).toBeVisible({ timeout: 15_000 });

  await page.getByRole('button', { name: 'Create segment' }).click();
  await expect(page).toHaveURL(/\/segments\/seg_\d+/);
  // WHY exact: Radix Toast also copies the text into a hidden live region, so a loose match finds two.
  await expect(page.getByText('Segment "E2E gold fans" created', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'E2E gold fans' })).toBeVisible();

  // --- Conflict: a teammate saves first, our save gets a 409 --------------------------------
  await page.getByRole('switch', { name: 'Autosave' }).click();
  await page.getByRole('button', { name: "Simulate a teammate's edit" }).click();
  await expect(page.getByText('A teammate saved version 2.', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Name' }).fill('E2E gold fans (mine)');
  await page.getByRole('button', { name: 'Save' }).click();
  const dialog = page.getByRole('dialog', { name: 'Someone else saved this segment' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Keep mine' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('save-status')).toHaveText('All changes saved');
  await expect(page.getByText('Version 3')).toBeVisible();

  // --- Accessibility and right-to-left -------------------------------------------------------
  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await page.getByRole('button', { name: 'Language' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('button', { name: 'حفظ' })).toBeVisible();
  const axeRtl = await new AxeBuilder({ page }).include('main').analyze();
  expect(axeRtl.violations.map((v) => v.id)).toEqual([]);
});
