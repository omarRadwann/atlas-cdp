/**
 * WHAT   Behaviour tests for the real-time lesson demos (ordering, reconnect, conflicts, batching).
 * WHY    The shared smoke test only proves the demos render. These prove the rules the lessons teach.
 * TOPIC  Testing: user-event on small demos, waiting for timers with findBy.
 * HOW    Each test renders one demo bare, clicks like a user and checks a visible number or message.
 * TRADE-OFF  Timer-based demos use short real waits instead of fake timers, to keep the tests simple.
 * SAY IT "Test the rule the lesson teaches, not the layout."
 * SEE    apps/portal/src/features/learn/lessons/_shared-2g/lessons-2g.test.tsx
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import batching from './batching.lesson.tsx';
import conflicts from './conflicts.lesson.tsx';
import ordering from './ordering-and-gaps.lesson.tsx';
import reconnect from './reconnect.lesson.tsx';
import transports from './transports.lesson.tsx';

afterEach(() => {
  cleanup();
});

function statValue(label: string): string {
  const el = screen.getByText(label).parentElement;
  return el?.lastElementChild?.textContent ?? '';
}

describe('realtime demos', () => {
  it('ordering: the first message is applied and the client remembers its number', async () => {
    const Demo = ordering.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Send one message' }));
    expect(statValue('Applied')).toBe('1');
    expect(screen.getByText(/Last seen by client: #1/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset' }));
    expect(statValue('Applied')).toBe('0');
  });

  it('conflicts: optimistic concurrency answers 409 to the stale tab', async () => {
    const Demo = conflicts.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.type(screen.getByLabelText('Segment name (tab A)'), ' A');
    await user.type(screen.getByLabelText('Segment name (tab B)'), ' B');
    await user.click(screen.getByRole('button', { name: 'Save tab A' }));
    await user.click(screen.getByRole('button', { name: 'Save tab B' }));
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('409 Conflict.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Take theirs (tab B)' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Segment name (tab B)')).toHaveValue('High-value customers A');
  });

  it('reconnect: connect opens the connection after a short wait', async () => {
    const Demo = reconnect.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText('Status: open')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Drop the connection' }));
    expect(screen.getByText('Status: reconnecting')).toBeInTheDocument();
  });

  it('reconnect: without jitter every client retries together', async () => {
    const Demo = reconnect.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('switch', { name: 'Jitter (random part of each delay)' }));
    await user.click(screen.getByRole('button', { name: /Simulate 12 clients/ }));
    expect(statValue('Most clients in one 100 ms window')).toBe('12');
  });

  it('transports: starting a push run counts the one open connection', async () => {
    const Demo = transports.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('radio', { name: 'WebSocket-like push' }));
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await user.click(screen.getByRole('button', { name: 'Send a message to the server' }));
    expect(statValue('Sent on the socket')).toBe('1');
    expect(statValue('HTTP requests')).toBe('1');
    await user.click(screen.getByRole('button', { name: 'Stop' }));
  });

  it('batching: messages arrive while running and stop when stopped', async () => {
    const Demo = batching.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => {
      expect(screen.getAllByText(/^message #/).length).toBeGreaterThan(0);
    });
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });
});
