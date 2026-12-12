/**
 * WHAT   `expectNoAxeViolations`: runs the axe accessibility engine on rendered DOM.
 * WHY    Accessibility bugs (missing labels, bad ARIA) are easy to add and hard to see.
 *        axe finds many of them automatically in every component test.
 * TOPIC  Testing: automated accessibility checks.
 * HOW    Calls `axe.run` on a container and fails with a readable list of rule ids.
 *        `color-contrast` is skipped because jsdom does not compute styles; Storybook's a11y
 *        addon and Playwright check contrast in a real browser.
 * TRADE-OFF  We call axe-core directly instead of vitest-axe/jest-axe: vitest-axe is unmaintained
 *        and jest-axe brings Jest types. axe finds only the issues a machine can check;
 *        many WCAG criteria need a person (focus order makes sense, text is clear).
 * SAY IT "axe in unit tests catches the cheap a11y mistakes early; manual checks catch the rest."
 * SEE    apps/portal/e2e/smoke.spec.ts
 */
import axe from 'axe-core';
import { expect } from 'vitest';

/**
 * Fails the test when axe finds violations inside `container`.
 * @example
 * const { container } = render(<Button>Save</Button>);
 * await expectNoAxeViolations(container);
 */
export async function expectNoAxeViolations(container: Element): Promise<void> {
  const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  const summary = results.violations.map((v) => `${v.id}: ${v.help} (${String(v.nodes.length)})`);
  expect(summary).toEqual([]);
}
