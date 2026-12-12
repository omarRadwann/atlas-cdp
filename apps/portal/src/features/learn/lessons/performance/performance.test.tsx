/**
 * WHAT   Behaviour tests for three performance demos: virtualization, code splitting and the search lab.
 * WHY    The shared smoke test only proves "renders". These prove the demo changes what it claims.
 * TOPIC  Testing: user events, async lazy loading, fake timers.
 * SAY IT "Test what the reader sees: the row count, the loaded panel, the counters."
 * SEE    apps/portal/src/features/learn/lessons/_shared-2g/lessons-2g.test.tsx
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import code from './code-splitting.lesson.tsx';
import debounceLab from './debounce-throttle-cancel.lesson.tsx';
import virtualization from './virtualization.lesson.tsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('performance demos', () => {
  it('virtualization: renders a small window, and all rows in plain mode', async () => {
    const Demo = virtualization.demo;
    const user = userEvent.setup();
    render(<Demo />);
    const region = screen.getByRole('region', { name: /scrollable list/i });
    const virtualCount = region.querySelectorAll('[data-row]').length;
    expect(virtualCount).toBeGreaterThan(0);
    expect(virtualCount).toBeLessThan(100);
    await user.click(screen.getByRole('switch', { name: 'Virtualized' }));
    expect(region.querySelectorAll('[data-row]')).toHaveLength(10_000);
  });

  it('code splitting: the panel loads only after the click', async () => {
    const Demo = code.demo;
    const user = userEvent.setup();
    render(<Demo />);
    expect(screen.queryByText(/Heavy panel loaded/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Load the heavy panel' }));
    expect(await screen.findByText(/Heavy panel loaded/)).toBeInTheDocument();
  });

  it('search lab: two quick keystrokes make one debounced search', async () => {
    vi.useFakeTimers();
    const Demo = debounceLab.demo;
    render(<Demo />);
    const input = screen.getByLabelText('Search made-up customers');
    fireEvent.change(input, { target: { value: 'a' } });
    fireEvent.change(input, { target: { value: 'am' } });
    expect(screen.getByText('Raw keystrokes').nextSibling?.textContent).toBe('2');
    // After the debounce wait, exactly one search starts.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });
    expect(screen.getByText('Requests started').nextSibling?.textContent).toBe('1');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByText('Requests finished').nextSibling?.textContent).toBe('1');
  });
});
