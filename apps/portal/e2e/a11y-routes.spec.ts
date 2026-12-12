/**
 * WHAT   An axe scan of every top-level route, signed in as an admin (who can see them all).
 * WHY    The flow specs scan the pages they walk through; this spec makes sure no route is
 *        missed, including list pages, the wizard, the sign-in page and Learn's topics map.
 * TOPIC  Accessibility testing with axe in a real browser (colour contrast included, which
 *        jsdom cannot check).
 * HOW    Scan the sign-in page, sign in, then for each route: go there, wait for its h1, and
 *        scan the whole page (shell included). The session survives page.goto (localStorage).
 * TRADE-OFF  axe finds only what a machine can check; the keyboard walkthroughs in the flow
 *        specs and manual checks cover the rest.
 * SAY IT "Every route gets an automated axe scan in CI; the flows add keyboard checks."
 * SEE    apps/portal/e2e/smoke.spec.ts, apps/portal/playwright.config.ts
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const ROUTES: readonly { path: string; heading: RegExp }[] = [
  { path: './', heading: /^Welcome/ },
  { path: './customers', heading: /^Customers$/ },
  { path: './customers/cus_000001', heading: /.+/ },
  { path: './identity', heading: /^Identity graph$/ },
  { path: './identity/sample', heading: /^Identity graph$/ },
  { path: './segments', heading: /^Segments$/ },
  { path: './segments/new', heading: /^Create segment$/ },
  { path: './pipelines', heading: /^Pipelines$/ },
  { path: './live', heading: /^Live dashboard$/ },
  { path: './copilot', heading: /^Co-pilot$/ },
  { path: './learn', heading: /^Learn$/ },
  { path: './learn/topics', heading: /^Topics map$/ },
  { path: './study', heading: /^Study guide$/ },
];

async function expectNoViolations(page: Page, where: string) {
  const result = await new AxeBuilder({ page }).analyze();
  const found = result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 160)).join(' | ')}`);
  expect(found, `axe violations on ${where}`).toEqual([]);
}

test('every route passes axe', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Sign in to Atlas' })).toBeVisible();
  await expectNoViolations(page, 'sign in');
  await page.getByRole('radio', { name: 'Admin' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).first()).toBeVisible();

  for (const route of ROUTES) {
    await page.goto(route.path);
    await expect(page.getByRole('heading', { level: 1, name: route.heading })).toBeVisible();
    // Skeletons and spinners are not the page; wait until the app reports it is idle.
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expectNoViolations(page, route.path);
  }
});
