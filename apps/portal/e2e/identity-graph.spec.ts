/**
 * WHAT   End-to-end test of the Identity graph explorer in a real browser against the production build.
 * WHY    jsdom cannot lay out React Flow or paint a canvas, and has no Web Worker. Only a real
 *        browser proves the graph draws, keyboard navigation moves between real nodes, and the
 *        large sample runs its layout in a worker.
 * TOPIC  Playwright: user-facing locators, keyboard testing, URL state, a canvas page, axe scan.
 * HOW    Sign in as an admin -> open Identity graph -> pick cus_000004 -> select the person with
 *        the search box -> arrow key to a neighbour (URL `node=` changes) -> open Merge and pick
 *        the second person in its Select -> axe on the page ->
 *        switch to the canvas renderer -> open the large sample with the canvas -> wait for the
 *        layout to finish -> click the canvas -> axe again.
 * SEE    apps/portal/src/features/identity-graph/README.md, apps/portal/e2e/smoke.spec.ts
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('explore an identity graph with both renderers', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Admin' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();

  const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
  await nav.getByRole('link', { name: 'Identity graph' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Identity graph' })).toBeVisible();

  // Pick a person through the form.
  await page.getByRole('textbox', { name: 'Customer id' }).fill('cus_000004');
  await page.getByRole('button', { name: 'Open graph' }).click();
  await expect(page).toHaveURL(/\/identity\/cus_000004/);
  const heading = page.getByRole('heading', { level: 2, name: /\(cus_000004\)/ });
  await expect(heading).toBeVisible();
  const personName = ((await heading.textContent()) ?? '').replace(' (cus_000004)', '');

  // React Flow drew one button per node.
  const graph = page.getByRole('group', { name: `Identity graph of ${personName}` });
  await expect(graph.getByRole('button', { name: `${personName} Person` })).toBeVisible();

  // Search and focus: the person is selected and shown in the details panel.
  await page.getByRole('combobox', { name: 'Find a node' }).fill(personName.slice(0, 4));
  await page.getByRole('option', { name: new RegExp(personName) }).click();
  await expect(page).toHaveURL(/node=idn_person_000004/);
  await expect(page.getByRole('complementary', { name: personName })).toBeVisible();

  // Keyboard navigation: arrow keys move the selection to a neighbouring node.
  const personNode = graph.getByRole('button', { name: `${personName} Person` });
  await personNode.focus();
  for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
    await page.keyboard.press(key);
    if (!page.url().includes('node=idn_person_000004')) break;
  }
  await expect(page).not.toHaveURL(/node=idn_person_000004/);
  await expect(page.locator(':focus')).toHaveAttribute('aria-pressed', 'true');

  // Mouse: a click selects a node and the + button expands it. (This caught a real bug: with
  // dragging, connecting and selecting all off, React Flow sets `pointer-events: none` on nodes.)
  await personNode.click();
  await expect(page).toHaveURL(/node=idn_person_000004/);
  await graph.getByRole('button', { name: `Expand ${personName}` }).click();
  await expect(page.getByText(/^Nodes added: \d+$/)).toBeVisible();

  // Merge dialog: the Select list must open ABOVE the dialog overlay. (This caught a real bug:
  // the list used a z-index below the overlay, so "overlay intercepts pointer events".)
  await page.getByRole('button', { name: 'Merge…' }).click();
  const mergeDialog = page.getByRole('dialog');
  await mergeDialog.getByRole('combobox', { name: 'Person to merge in' }).click();
  const second = page.getByRole('option').nth(1);
  const secondName = (await second.textContent()) ?? '';
  await second.click();
  await expect(mergeDialog.getByRole('note')).toContainText(`${secondName} will be merged into ${personName}`);
  await mergeDialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(mergeDialog).toBeHidden();

  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Same graph, other renderer: the URL keeps the choice.
  await page.getByRole('button', { name: 'Canvas' }).click();
  await expect(page).toHaveURL(/renderer=canvas/);
  await expect(page.getByRole('application', { name: `Identity graph of ${personName}` })).toBeVisible();

  // Large sample on the canvas, laid out in a Web Worker.
  await page.getByRole('link', { name: 'Large sample' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Large sample graph' })).toBeVisible();
  const canvas = page.getByRole('application', { name: /Sample identity graph with/ });
  await expect(canvas).toBeVisible();
  await expect(page.getByText(/Layout finished after \d+ steps/)).toBeVisible({ timeout: 30_000 });

  // Performance panel (on by default): the layout ran in a worker, not on the main thread.
  await expect(page.getByRole('switch', { name: 'Show performance' })).toBeChecked();
  await expect(page.getByText('Web Worker')).toBeVisible();

  // Keyboard on the canvas: an arrow key selects the node nearest the centre.
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText(/^Selected /)).toBeAttached();

  const axeSample = await new AxeBuilder({ page }).include('main').analyze();
  expect(axeSample.violations.map((v) => v.id)).toEqual([]);
});
