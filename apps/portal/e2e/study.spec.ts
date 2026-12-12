/**
 * WHAT   End-to-end test of the Study panel in a real browser against the production build.
 * WHY    Only a real browser proves the full loop: the lazy panel chunk loads, the service-worker
 *        mock answers a real request, the HttpClient's observer logs it, and the panel explains it.
 * TOPIC  Playwright: user-facing locators, landmarks, axe with the panel open.
 * HOW    Sign in -> Customers -> open the panel -> Requests tab -> expand a `GET /customers` entry
 *        and see its explanation -> Interview tab -> reveal an answer -> axe on the whole page.
 * SEE    apps/portal/src/study/components/StudyPanel.tsx, apps/portal/e2e/a11y-routes.spec.ts
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('the Study panel explains live requests and drills interview questions', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Marketer' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();

  const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
  await nav.getByRole('link', { name: 'Customers' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Customers' })).toBeVisible();

  await page.getByRole('button', { name: 'Study' }).click();
  const panel = page.getByRole('complementary', { name: 'Study panel' });
  await expect(panel).toBeVisible();
  // The page stays usable next to the docked panel.
  await expect(page.getByRole('table', { name: 'Customers' })).toBeVisible();

  // Requests: the list request made by the page is in the log, with its explanation.
  await panel.getByRole('tab', { name: 'Requests' }).click();
  const entry = panel.getByRole('button', { name: /^GET ?\/customers\?/ }).first();
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(panel.getByText('Permission', { exact: true }).first()).toBeVisible();
  await expect(panel.getByText('customers:read').first()).toBeVisible();
  await expect(panel.getByText('No study note explains this request.')).toHaveCount(0);

  // Interview: reveal an answer.
  await panel.getByRole('tab', { name: 'Interview' }).click();
  await panel.getByRole('button', { name: 'Show answer' }).click();
  await expect(panel.getByRole('button', { name: 'Hide answer' })).toBeVisible();
  await expect(panel.locator('#study-answer')).toBeVisible();

  // The panel is still open after a reload (saved in localStorage).
  await page.reload();
  await expect(page.getByRole('complementary', { name: 'Study panel' })).toBeVisible();

  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 120)).join(' | ')}`)).toEqual([]);
});
