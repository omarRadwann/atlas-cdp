/**
 * WHAT   End-to-end test of the pipeline canvas in a real browser against the production build.
 * WHY    jsdom cannot lay out or drag, so only a real browser proves that React Flow handles,
 *        connection validation while dragging, autosave and the saved version survive a reload.
 * TOPIC  Playwright: dragging between React Flow handles with the mouse API; user-facing locators;
 *        axe scan of a canvas page.
 * HOW    Sign in as an analyst -> create an empty pipeline -> add 4 nodes from the palette ->
 *        tidy the layout -> drag one link and add the others with the keyboard Connect form ->
 *        drag an invalid link and read the reason -> undo -> save -> reload -> the 4 nodes and
 *        3 links are still there -> axe on the editor.
 *        A second test uses only the keyboard: add a node (Enter), select it (Enter), move it
 *        (arrow key), delete it (Delete) and undo (Ctrl+Z). Undo works because focus returns to
 *        the canvas after the delete (see PipelineCanvas.tsx).
 * TRADE-OFF  Handles are found by React Flow's own class names and `data-handleid`. That ties the
 *        test to the library's markup, but there is no user-facing name for a 12 px port dot.
 * SAY IT "Drag and keyboard both run in a real browser; the keyboard test found a focus bug."
 * SEE    apps/portal/src/features/pipelines/README.md, apps/portal/e2e/smoke.spec.ts
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

/** The React Flow node whose accessible name (its label) is `label`. */
const nodeByLabel = (page: Page, label: string) => page.locator('.react-flow__node', { hasText: label });

/** Drags with the real mouse from one handle to another, in small steps like a person would. */
async function dragBetween(page: Page, from: Locator, to: Locator) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error('handle not visible');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

/**
 * Waits until an element stops moving.
 * WHY: "Tidy up" animates the viewport (`fitView` with a 300 ms duration). A drag that starts
 * mid-animation grabs a handle at its old position and misses the target.
 */
async function waitUntilStill(locator: Locator) {
  await expect
    .poll(async () => {
      const first = await locator.boundingBox();
      await locator.page().waitForTimeout(100);
      const second = await locator.boundingBox();
      return first !== null && second !== null && first.x === second.x && first.y === second.y;
    })
    .toBe(true);
}

/** Uses the side panel's Connect form (the keyboard path) on the selected node. */
async function connectWithForm(page: Page, targetLabel: string) {
  await page.getByRole('combobox', { name: 'To node' }).click();
  await page.getByRole('option', { name: targetLabel }).click();
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await expect(page.getByText('Connected.')).toBeVisible();
}

test('build a 4-node pipeline, refuse a bad link, undo, save and reload', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Analyst' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();

  const nav = page.getByRole('navigation', { name: 'Main navigation' }).first();
  await nav.getByRole('link', { name: 'Pipelines' }).click();

  // Create an empty pipeline.
  await page.getByRole('button', { name: 'New pipeline' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Name' }).fill('E2E pipeline');
  await dialog.getByRole('radio', { name: 'Empty canvas' }).click();
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/pipelines\/pip_/);

  // Add four nodes with the palette buttons (the keyboard path of drag-from-palette).
  const palette = page.getByRole('region', { name: 'Node palette' });
  for (const name of ['Web events', 'Filter', 'Identity resolution', 'Segment store']) {
    await palette.getByRole('button', { name: `Add ${name}` }).click();
  }
  await expect(page.locator('.react-flow__node')).toHaveCount(4);

  // Tidy up so the nodes stand in a row and their handles can be reached.
  await page.getByRole('button', { name: 'Tidy up' }).click();
  await page.getByRole('menuitem', { name: 'dagre (fewer crossings)' }).click();

  // 1) An INVALID drag: web events (events) -> segment store (profiles only).
  const webOut = nodeByLabel(page, 'Web events').locator('.react-flow__handle[data-handleid="out"]');
  const segmentIn = nodeByLabel(page, 'Segment store').locator('.react-flow__handle[data-handleid="in"]');
  await waitUntilStill(segmentIn);
  await dragBetween(page, webOut, segmentIn);
  await expect(page.getByRole('alert').filter({ hasText: 'Connection refused' })).toContainText(
    'accepts profiles, not events',
  );
  await expect(page.locator('.react-flow__edge')).toHaveCount(0);
  // The message sits over the top of the canvas; dismiss it so it does not cover a handle.
  await page
    .getByRole('alert')
    .filter({ hasText: 'Connection refused' })
    .getByRole('button', { name: 'Dismiss' })
    .click();

  // 2) A VALID drag: web events -> filter.
  const filterIn = nodeByLabel(page, 'Filter').locator('.react-flow__handle[data-handleid="in"]');
  await dragBetween(page, webOut, filterIn);
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);

  // 3) The other two links with the keyboard Connect form.
  await nodeByLabel(page, 'Filter').click();
  await connectWithForm(page, 'Identity resolution');
  await nodeByLabel(page, 'Identity resolution').click();
  await connectWithForm(page, 'Segment store');
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);

  // 4) Undo the last link with Ctrl+Z (shortcuts work while focus is inside the editor), then redo it.
  await nodeByLabel(page, 'Segment store').focus();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);

  // 5) Save, reload, and the saved graph comes back from the mock server.
  await page.getByRole('button', { name: 'Save' }).click();
  // WHY a regex: a plain string in hasText is a case-insensitive substring, so it would also match
  // "Unsaved changes" and the reload could cancel the save.
  await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible();
  await page.reload();
  await expect(page.locator('.react-flow__node')).toHaveCount(4);
  await expect(page.locator('.react-flow__edge')).toHaveCount(3);
  await page.getByRole('tab', { name: /Problems/ }).click();
  await expect(page.getByText('No problems')).toBeVisible();

  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
});

test('keyboard only: add a node, select it, move it, delete it and undo', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Analyst' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .first()
    .getByRole('link', { name: 'Pipelines' })
    .click();
  await page.getByRole('button', { name: 'New pipeline' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Keyboard pipeline');
  await dialog.getByRole('radio', { name: 'Empty canvas' }).click();
  await dialog.getByRole('button', { name: 'Create' }).click();
  await expect(page).toHaveURL(/\/pipelines\/pip_/);

  // Palette button: focus and Enter, no mouse. The live region announces the new node.
  await page
    .getByRole('region', { name: 'Node palette' })
    .getByRole('button', { name: /Web events/ })
    .focus();
  await page.keyboard.press('Enter');
  const node = nodeByLabel(page, 'Web events');
  await expect(node).toHaveCount(1);
  await expect(page.getByText('Added Web events')).toBeAttached();

  // React Flow nodes are in the tab order: focus, select with Enter, nudge with an arrow key.
  await node.focus();
  await page.keyboard.press('Enter');
  await expect(node).toHaveClass(/selected/);
  const before = await node.boundingBox();
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await node.boundingBox())?.x ?? 0).toBeGreaterThan(before?.x ?? 0);

  // Delete removes it; undo brings it back.
  await page.keyboard.press('Delete');
  await expect(node).toHaveCount(0);
  // Focus goes back to the canvas (not <body>), so the editor shortcuts still work.
  await expect(page.locator('.react-flow[aria-label="Pipeline canvas"]')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(node).toHaveCount(1);
});
