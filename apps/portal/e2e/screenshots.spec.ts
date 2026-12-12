/**
 * WHAT   Captures the README screenshots into docs/screenshots/.
 * WHY    Screenshots taken by a script stay current: rerun it after a UI change.
 * TOPIC  Playwright as a tool, not only a test runner.
 * HOW    Skipped in normal runs. Run it with: SCREENSHOTS=1 pnpm --filter @atlas/portal test:e2e screenshots
 *        It signs in as an admin and saves one PNG per product at 1440 x 900.
 * TRADE-OFF  Live data (the dashboard) differs on every run, so the images change each time.
 * SEE    README.md
 */
import { expect, test } from '@playwright/test';

const OUT = '../../docs/screenshots';

const SHOTS: readonly { file: string; path: string; heading: RegExp; settle?: number }[] = [
  { file: 'customers.png', path: './customers', heading: /^Customers$/ },
  { file: 'customer-360.png', path: './customers/cus_000001', heading: /.+/ },
  { file: 'identity-graph.png', path: './identity/cus_000004', heading: /^Identity graph$/, settle: 1500 },
  { file: 'segment-builder.png', path: './segments/new', heading: /^Create segment$/ },
  { file: 'live-dashboard.png', path: './live', heading: /^Live dashboard$/, settle: 3000 },
  { file: 'copilot.png', path: './copilot', heading: /^Co-pilot$/ },
  { file: 'learn-topics.png', path: './learn/topics', heading: /^Topics map$/ },
];

test.skip(!process.env.SCREENSHOTS, 'Set SCREENSHOTS=1 to capture README images.');

test('capture README screenshots', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./');
  await page.getByRole('radio', { name: 'Admin' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('navigation', { name: 'Main navigation' }).first()).toBeVisible();

  for (const shot of SHOTS) {
    await page.goto(shot.path);
    await expect(page.getByRole('heading', { level: 1, name: shot.heading })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await page.waitForTimeout(shot.settle ?? 500);
    await page.screenshot({ path: `${OUT}/${shot.file}` });
  }

  // The pipeline editor: open the first pipeline in the list.
  await page.goto('./pipelines');
  await page.getByRole('main').locator('a[href*="/pipelines/pip_"]').first().click();
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/pipeline-editor.png` });
});
