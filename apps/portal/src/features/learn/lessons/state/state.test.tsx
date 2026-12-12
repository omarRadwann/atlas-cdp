/**
 * WHAT   Behaviour tests for a few State-track demos.
 * WHY    The shared 2G test only proves the demos render. These prove the key lesson claim of each demo.
 * TOPIC  Testing: user events, waitFor, simulated timers in demos.
 * HOW    Each test renders one lesson demo bare and checks the visible result.
 * SAY IT "A demo that teaches a behaviour should have a test for that behaviour."
 * SEE    apps/portal/src/features/learn/lessons/_shared-2g/lessons-2g.test.tsx
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { LessonModule } from '../../types.ts';

const modules = import.meta.glob<LessonModule>('./*.lesson.tsx', { eager: true });
const lessons = Object.values(modules).map((m) => m.default);

function demoOf(id: string) {
  const lesson = lessons.find((l) => l.id === id);
  if (!lesson) throw new Error(`missing ${id}`);
  return lesson.demo;
}

afterEach(() => {
  cleanup();
});

describe('state lessons: behaviour', () => {
  it('has all seven lessons', () => {
    expect(lessons.map((l) => l.id).sort()).toEqual(
      [
        'state/derived-state',
        'state/jotai',
        'state/optimistic-updates',
        'state/redux-toolkit',
        'state/server-vs-client-state',
        'state/url-state',
        'state/zustand',
      ].sort(),
    );
  });

  it('url-state: bad values fall back to defaults', async () => {
    const Demo = demoOf('state/url-state');
    const user = userEvent.setup();
    render(<Demo />);
    const address = screen.getByLabelText(/Address/);
    await user.clear(address);
    await user.type(address, '?city=Mars&page=abc&q=ana');
    await user.click(screen.getByRole('button', { name: 'Go' }));
    expect(screen.getByText('city = all')).toBeInTheDocument();
    expect(screen.getByText(/page = 1 of/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('city = Cairo')).toBeInTheDocument();
  });

  it('redux-toolkit: adding a toast writes to the action log and the list', async () => {
    const Demo = demoOf('state/redux-toolkit');
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Add error toast' }));
    expect(within(screen.getByRole('list', { name: 'Toasts' })).getByText(/Failed #1/)).toBeInTheDocument();
    expect(screen.getByText(/action demo\/addToast/)).toBeInTheDocument();
  });

  it('jotai: the derived total follows the quantity', async () => {
    const Demo = demoOf('state/jotai');
    const user = userEvent.setup();
    render(<Demo />);
    expect(screen.getByText('Total: 40')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add 1' }));
    expect(screen.getByText('Total: 60')).toBeInTheDocument();
  });

  it('server-vs-client-state: three Query widgets share one request', async () => {
    const Demo = demoOf('state/server-vs-client-state');
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'TanStack Query' }));
    await waitFor(() => expect(screen.getAllByText(/customers \(response #1\)/)).toHaveLength(3));
    const stat = screen.getByText('Requests to the simulated server').parentElement;
    expect(stat).toHaveTextContent('1');
  });

  it('optimistic-updates: a failed save rolls the switch back', async () => {
    const Demo = demoOf('state/optimistic-updates');
    const user = userEvent.setup();
    render(<Demo />);
    const email = await screen.findByRole('switch', { name: 'Email marketing' }, { timeout: 3000 });
    expect(email).toBeChecked();
    await user.click(screen.getByRole('switch', { name: 'Make the next save fail' }));
    await user.click(email);
    expect(email).not.toBeChecked();
    await waitFor(() => expect(screen.getByText(/rolled back email/)).toBeInTheDocument(), { timeout: 3000 });
    expect(email).toBeChecked();
  }, 10000);

  it('derived-state: the computed total is right at once', async () => {
    const Demo = demoOf('state/derived-state');
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Add item' }));
    // Computed panel: 10 + 20 + 30 = 60 straight away.
    expect(screen.getAllByText('60').length).toBeGreaterThan(0);
  });
});
