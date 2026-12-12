/**
 * WHAT   Integration tests for the co-pilot page and the co-pilot sheet in the segment editor.
 * WHY    They prove the whole path a user takes: type, stream, read the diff, accept, and land
 *        on a real saved segment (or see Undo bring the old rules back).
 * TOPIC  Integration testing with RTL on the real router, store and mock back end; testing a
 *        `React.lazy` component (find* queries wait for the chunk); axe in jsdom.
 * HOW    The page is rendered at /copilot as a role. The engine streams with no pause between
 *        tokens (mocked), and `findBy*` waits for the final state. The editor test opens seg_3 and uses the
 *        sheet.
 * TRADE-OFF  Radix Select popups are awkward in jsdom, so the "answer quality" select is
 *        covered by the engine unit tests and the Playwright spec instead.
 * SAY IT "Test the user's path end to end in jsdom; keep the tricky popups for the browser."
 * SEE    apps/portal/src/features/copilot/pages/CopilotPage.tsx, apps/portal/e2e/copilot.spec.ts
 */
import { getSegment, resetSegments } from '@atlas/mock-server/segments';
import { screen, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';

// WHY: no artificial pause between tokens; the streaming itself is covered in engine.test.ts.
vi.mock('../engine/local-engine.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../engine/local-engine.ts')>();
  return { ...actual, localEngine: actual.createLocalEngine({ delayMs: 0 }) };
});

// WHY: mount only the two features this test needs.
vi.mock('@/app/features/registry.ts', async () => {
  const copilot = await import('../index.ts');
  const segments = await import('@/features/segments/index.ts');
  const list = [segments.feature, copilot.feature];
  return { features: list, collectFeatures: () => list };
});

afterEach(() => {
  resetSegments();
});

async function features() {
  const copilot = await import('../index.ts');
  const segments = await import('@/features/segments/index.ts');
  return [segments.feature, copilot.feature];
}

describe('co-pilot page', () => {
  it('streams an answer, shows the notes and diff, and creates a draft segment on accept', async () => {
    const { user, router } = await renderWithProviders({
      route: '/copilot',
      role: 'marketer',
      features: await features(),
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Co-pilot' })).toBeInTheDocument();
    expect(screen.getByText('Local parser, no AI model.')).toBeInTheDocument();

    await user.type(
      screen.getByRole('textbox', { name: 'Describe the audience' }),
      'Gold customers in Dubai who bought last week',
    );
    await user.click(screen.getByRole('button', { name: 'Ask' }));

    expect(await screen.findByText('Answer checked and valid. Review the change below.')).toBeInTheDocument();
    const notes = screen.getByRole('region', { name: 'What the parser understood' });
    expect(within(notes).getByText('"dubai" → City')).toBeInTheDocument();
    const diff = screen.getByRole('list', { name: 'Rules after the change' });
    expect(within(diff).getByText('City is any of Dubai')).toBeInTheDocument();

    const results = await axe.run(screen.getByRole('main'), { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Create draft segment' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: /^Co-pilot: Gold customers in Dubai/ }),
    ).toBeInTheDocument();
    const id = router.state.location.pathname.split('/').pop() ?? '';
    expect(getSegment(id)?.status).toBe('draft');
  });

  it('says what it could not use instead of guessing', async () => {
    const { user } = await renderWithProviders({ route: '/copilot', role: 'marketer', features: await features() });
    await screen.findByRole('heading', { level: 1, name: 'Co-pilot' });
    await user.type(screen.getByRole('textbox', { name: 'Describe the audience' }), 'Women in Dubai{Enter}');
    expect(await screen.findByText('Atlas has no gender data, so "women" was ignored.')).toBeInTheDocument();
  });

  it('refuses a sentence it does not understand at all', async () => {
    const { user } = await renderWithProviders({ route: '/copilot', role: 'marketer', features: await features() });
    await screen.findByRole('heading', { level: 1, name: 'Co-pilot' });
    await user.type(screen.getByRole('textbox', { name: 'Describe the audience' }), 'hello there{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('No rules were found in the sentence.');
    expect(screen.queryByRole('button', { name: 'Create draft segment' })).not.toBeInTheDocument();
  });
});

describe('co-pilot in the segment editor', () => {
  it('replaces the rules as one undo step', async () => {
    const { user } = await renderWithProviders({
      route: '/segments/seg_3',
      role: 'marketer',
      features: await features(),
    });
    await screen.findByRole('heading', { level: 1, name: 'Engaged email buyers' });
    await user.click(screen.getByRole('switch', { name: 'Autosave' }));
    expect(screen.getByRole('region', { name: 'Rule group, level 2' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Co-pilot' }));
    const sheet = await screen.findByRole('dialog', { name: 'Co-pilot' });
    await user.type(
      await within(sheet).findByRole('textbox', { name: 'Describe the audience' }),
      'Gold customers in Dubai{Enter}',
    );
    const diff = await within(sheet).findByRole('list', { name: 'Rules after the change' });
    expect(within(diff).getByText('City is any of Dubai')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Replace the rules' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Rule group, level 2' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('region', { name: 'Rule group, level 2' })).toBeInTheDocument();
  });

  it('is hidden for a role without copilot:use', async () => {
    await renderWithProviders({ route: '/segments/seg_3', role: 'analyst', features: await features() });
    await screen.findByRole('heading', { level: 1, name: 'Engaged email buyers' });
    expect(screen.queryByRole('button', { name: 'Co-pilot' })).not.toBeInTheDocument();
  });
});
