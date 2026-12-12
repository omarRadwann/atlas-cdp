/**
 * WHAT   Integration tests for the Learn hub: home, search in the URL, a lesson page, progress,
 *        prev/next, not-found, the quiz, a crashing demo, and Arabic (RTL).
 * WHY    The framework is what every lesson (2F and 2G) relies on; these tests use the real app
 *        routes, store, i18n and mock back end.
 * TOPIC  Integration testing with React Testing Library and a memory router.
 * SEE    apps/portal/src/shared/test/render.tsx
 */
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';

describe('Learn hub', () => {
  it('lists tracks, filters with ?q= and opens a lesson', async () => {
    const { user, router } = await renderWithProviders({ route: '/learn', role: 'viewer' });
    const title = await screen.findByRole('heading', { level: 1, name: 'Learn' });
    const home = title.closest('section');
    if (!home) throw new Error('no section');
    expect(within(home).getByRole('heading', { level: 2, name: /React internals/ })).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search lessons' }), 'tearing');
    expect(router.state.location.search).toBe('?q=tearing');
    const main = home;
    const link = await within(main).findByRole('link', { name: /useSyncExternalStore and tearing/ });
    // WHY waitFor: the list filters with useDeferredValue, so for a moment the old list can still show.
    await waitFor(() => expect(within(main).getAllByRole('link')).toHaveLength(1));

    await user.click(link);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'useSyncExternalStore and tearing' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/react-internals/use-sync-external-store');
    expect(screen.getByText('Say it in the interview')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Interview questions' })).toBeInTheDocument();
  });

  it('shows an empty state when nothing matches', async () => {
    await renderWithProviders({ route: '/learn?q=zzzz-nothing', role: 'viewer' });
    expect(await screen.findByText('No lessons match "zzzz-nothing"')).toBeInTheDocument();
  });

  it('marks a lesson done, updates the sidebar and keeps it after navigation', async () => {
    const { user } = await renderWithProviders({ route: '/learn/react-internals/render-vs-commit', role: 'viewer' });
    await screen.findByRole('heading', { level: 1, name: 'Render vs commit' });
    await user.click(screen.getByRole('button', { name: 'Mark as done' }));
    expect(screen.getByRole('button', { name: 'Done' })).toHaveAttribute('aria-pressed', 'true');
    const nav = screen.getByRole('navigation', { name: 'Lesson tracks' });
    expect(within(nav).getByRole('link', { name: /Render vs commit\s*\(Done\)/ })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /Next lesson/ }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Fiber and scheduling' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark as done' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('reveals a model answer and grades it', async () => {
    const { user } = await renderWithProviders({ route: '/learn/react-internals/batching', role: 'viewer' });
    await screen.findByRole('heading', { level: 1, name: 'Batching and state updates' });
    const [show] = screen.getAllByRole('button', { name: 'Show answer' });
    if (!show) throw new Error('no question');
    expect(show).toHaveAttribute('aria-expanded', 'false');
    await user.click(show);
    expect(show).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getAllByRole('button', { name: 'I knew it' })[0] ?? show);
    expect(screen.getByText(/1 of 3 known/)).toBeInTheDocument();
  });

  it('keeps a crashing demo inside its boundary', async () => {
    const { user } = await renderWithProviders({ route: '/learn/react-internals/error-boundaries', role: 'viewer' });
    await screen.findByRole('heading', { level: 1, name: 'Error boundaries' });
    await user.click(screen.getByRole('button', { name: 'Throw in render' }));
    expect(await screen.findByText('Render widget failed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Throw in an effect' })).toBeInTheDocument();
  });

  it('shows a not-found state for an unknown lesson', async () => {
    await renderWithProviders({ route: '/learn/react-internals/nope', role: 'viewer' });
    expect(await screen.findByText('Lesson not found')).toBeInTheDocument();
  });

  it('works in Arabic: translated chrome, English lesson body marked as such', async () => {
    await renderWithProviders({ route: '/learn/typescript/branded-types', role: 'viewer', language: 'ar' });
    expect(await screen.findByText('نص الدروس والعروض باللغة الإنجليزية.')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'مسارات الدروس' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveAttribute('lang', 'en');
  });
});
