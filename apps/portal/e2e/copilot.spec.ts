/**
 * WHAT   End-to-end test of the co-pilot in a real browser against the production build.
 * WHY    Proves the streamed answer, the guard (with a deliberately bad answer), the Arabic path
 *        and "accept creates a real segment" all work together, and that the page passes axe.
 * TOPIC  Playwright: role-based locators, Radix Select in a real browser, axe per page.
 * HOW    Sign in as a marketer, ask in English, pick "Cut-off JSON" to see the refusal, ask again
 *        correctly, accept, and land on the new segment in the builder. Then switch to Arabic.
 * TRADE-OFF  The answer streams with a short real delay, so the test waits on the final status
 *        text instead of fixed sleeps.
 * SAY IT "E2E tests follow the user's path and wait on what the user sees, never on timers."
 * SEE    apps/portal/src/features/copilot/pages/CopilotPage.tsx, apps/portal/src/features/copilot/__tests__/copilot-ui.test.tsx
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('ask the co-pilot, see the guard refuse a bad answer, then accept a good one', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Marketer' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .first()
    .getByRole('link', { name: 'Co-pilot' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Co-pilot' })).toBeVisible();
  await expect(page.getByText('Local parser, no AI model.')).toBeVisible();

  const sentence = page.getByRole('textbox', { name: 'Describe the audience' });
  await sentence.fill('Platinum or gold customers in Dubai who bought in the last week');

  // A bad answer: the guard refuses it and nothing can be accepted.
  await page.getByRole('combobox', { name: 'Answer quality' }).click();
  await page.getByRole('option', { name: 'Cut-off JSON' }).click();
  await page.getByRole('button', { name: 'Ask' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Refused by the check' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create draft segment' })).toHaveCount(0);

  // A good answer: notes, diff, axe, accept.
  await page.getByRole('combobox', { name: 'Answer quality' }).click();
  await page.getByRole('option', { name: 'Correct answer' }).click();
  await page.getByRole('button', { name: 'Ask' }).click();
  await expect(page.getByText('Answer checked and valid. Review the change below.')).toBeVisible();
  const diff = page.getByRole('list', { name: 'Rules after the change' });
  await expect(diff.getByText('Loyalty tier is any of Platinum, Gold')).toBeVisible();
  await expect(diff.getByText('City is any of Dubai')).toBeVisible();

  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await page.getByRole('button', { name: 'Create draft segment' }).click();
  await expect(page).toHaveURL(/\/segments\/seg_/);
  await expect(page.getByRole('heading', { level: 1, name: /^Co-pilot: Platinum or gold/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Values for City: Dubai/ })).toBeVisible();
});

test('the co-pilot reads simple Arabic', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('radio', { name: 'Marketer' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('button', { name: 'Language' }).click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByRole('link', { name: 'المساعد' }).first().click();

  await page.getByRole('textbox', { name: 'صِف الجمهور' }).fill('العملاء في الكويت الذين لم يشتروا خلال 60 يوم');
  await page.getByRole('button', { name: 'اسأل' }).click();
  await expect(page.getByText('تم فحص الإجابة وهي صحيحة. راجع التغيير أدناه.')).toBeVisible();
  await expect(page.getByRole('list', { name: 'القواعد بعد التغيير' }).getByRole('listitem')).toHaveCount(3);
});
