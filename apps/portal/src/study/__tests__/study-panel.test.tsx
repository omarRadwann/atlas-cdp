/**
 * WHAT   UI test of the Study panel inside the real app shell, with fixture content.
 * WHY    Proves the whole loop: the header button opens the lazy panel, the panel picks the page
 *        for the route, "Try it" progress persists, flashcards reveal answers, and a request in
 *        the log shows its explanation.
 * TOPIC  Integration testing with RTL; `vi.mock` to swap a data module for fixtures; user-event.
 * HOW    `study-content.ts` is mocked to return two fixture pages, so the test does not depend on
 *        the real (changing) content. A fake request is pushed into the app's RequestLog through
 *        the same observer the HttpClient uses.
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/test/index.ts';
import { PROGRESS_STORAGE_KEY } from '../progress.ts';

vi.mock('../study-content.ts', async () => {
  const { note, page } = await import('./fixtures.ts');
  const customers = page({
    id: 'customers-fixture',
    title: 'Customers fixture',
    chapter: 2,
    routes: ['/customers'],
    tryIt: [
      { id: 'gold', action: 'Pick Tier = Gold.', notice: 'The URL gets ?tier=gold.' },
      { id: 'next', action: 'Go to page 2.', notice: 'One request per page.' },
    ],
    requests: [note('GET', '/study-demo/:id', { explain: 'Demo request explained here.' })],
    sayIt: [{ question: 'Why put filters in the URL?', answer: 'So a link can be shared and reloads keep them.' }],
  });
  const overview = page({ id: 'overview', title: 'Overview fixture', chapter: 0 });
  return { studyPages: [overview, customers], contentFiles: [], contentModules: {} };
});

describe('Study panel', () => {
  it('opens, shows the page, saves progress, reveals answers and explains requests', async () => {
    const { user, context } = await renderWithProviders({ route: '/customers', role: 'marketer' });

    await user.click(await screen.findByRole('button', { name: 'Study' }));
    const panel = await screen.findByRole('complementary', { name: 'Study panel' });
    expect(within(panel).getByRole('heading', { name: 'Customers fixture' })).toBeInTheDocument();

    // "Try it": tick a step; it is saved in localStorage.
    const step = within(panel).getByRole('checkbox', { name: /Pick Tier = Gold/ });
    await user.click(step);
    expect(step).toHaveAttribute('aria-checked', 'true');
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toContain('gold');
    expect(within(panel).getByRole('progressbar', { name: 'Try it progress' })).toHaveAttribute('aria-valuenow', '1');

    // Interview: the answer is hidden until "Show answer".
    await user.click(within(panel).getByRole('tab', { name: 'Interview' }));
    expect(within(panel).getByText('Why put filters in the URL?')).toBeInTheDocument();
    expect(within(panel).queryByText(/So a link can be shared/)).not.toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Show answer' }));
    expect(within(panel).getByText(/So a link can be shared/)).toBeInTheDocument();

    // Requests: a request appears in the log and expands to its explanation.
    await user.click(within(panel).getByRole('tab', { name: 'Requests' }));
    expect(within(panel).getByText('Not seen yet')).toBeInTheDocument();
    context.requestLog.httpObserver.onRequestStart({
      id: 9999,
      method: 'GET',
      path: '/study-demo/42',
      query: '',
      body: undefined,
      bodyValue: undefined,
      startedAt: Date.now(),
    });
    context.requestLog.httpObserver.onRequestEnd({
      id: 9999,
      outcome: 'ok',
      status: 200,
      durationMs: 12,
      data: { ok: 1 },
    });
    const row = await within(panel).findByRole('button', { name: /\/study-demo\/42/ });
    await user.click(row);
    expect(within(panel).getByText('Demo request explained here.')).toBeInTheDocument();
    expect(within(panel).getByText('{"ok":1}')).toBeInTheDocument();
    expect(within(panel).getByText('Every request this page makes has been seen.')).toBeInTheDocument();

    // The tab and the open state are saved.
    expect(localStorage.getItem('atlas.study.panel.v1')).toContain('"open":true');
  });

  it('restores the open panel and ticked steps after a reload', async () => {
    localStorage.setItem('atlas.study.panel.v1', JSON.stringify({ open: true, tab: 'page' }));
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ 'customers-fixture': ['gold'] }));
    await renderWithProviders({ route: '/customers', role: 'marketer' });
    const panel = await screen.findByRole('complementary', { name: 'Study panel' });
    await waitFor(() => {
      expect(within(panel).getByRole('checkbox', { name: /Pick Tier = Gold/ })).toHaveAttribute('aria-checked', 'true');
    });
    expect(within(panel).getByRole('checkbox', { name: /Go to page 2/ })).toHaveAttribute('aria-checked', 'false');
  });

  it('toggles with Alt+Shift+S and falls back to the overview page', async () => {
    const { user } = await renderWithProviders({ route: '/forbidden', role: 'marketer' });
    await screen.findByRole('button', { name: 'Study' });
    await user.keyboard('{Alt>}{Shift>}S{/Shift}{/Alt}');
    const panel = await screen.findByRole('complementary', { name: 'Study panel' });
    expect(within(panel).getByRole('heading', { name: 'Overview fixture' })).toBeInTheDocument();
    await user.keyboard('{Alt>}{Shift>}S{/Shift}{/Alt}');
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'Study panel' })).not.toBeInTheDocument();
    });
  });
});
