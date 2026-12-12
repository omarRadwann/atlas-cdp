/**
 * WHAT   Behaviour tests for the testing-track demos (msw, axe, rtl-queries, async-and-sockets).
 * WHY    The shared smoke test only proves the demos render. These prove the buttons do something real.
 * TOPIC  Testing: user-event against demos that wrap real libraries (MSW, axe-core, Testing Library).
 * SAY IT "A demo that wraps a real library should have one test that uses it."
 * SEE    apps/portal/src/features/learn/lessons/_shared-2g/lessons-2g.test.tsx
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import sockets from './async-and-sockets.lesson.tsx';
import axeLesson from './axe.lesson.tsx';
import msw from './msw.lesson.tsx';
import rtl from './rtl-queries.lesson.tsx';

describe('testing demos', () => {
  it('msw: default list answers 200, the 500 override wins when on', async () => {
    const Demo = msw.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findAllByText(/-> 200 .*default: list/)).not.toHaveLength(0);
    await user.click(screen.getByRole('switch', { name: /Return 500/ }));
    await user.click(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findAllByText(/-> 500 .*override: 500 error/)).not.toHaveLength(0);
  });

  it('axe: clean sandbox has no violations, a missing label is reported', async () => {
    const Demo = axeLesson.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Run axe' }));
    expect(await screen.findByText('No violations found in the sandbox.')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Input without a label/ }));
    await user.click(screen.getByRole('button', { name: 'Run axe' }));
    const list = await screen.findByRole('list', { name: 'Violations' });
    expect(within(list).getByText('label')).toBeInTheDocument();
  });

  it('rtl-queries: preset finds the button, missing text with getBy shows the real error', async () => {
    const Demo = rtl.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Button by role and name' }));
    expect(await screen.findByText(/Found: <button/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Missing text with getBy' }));
    expect(await screen.findByText(/Unable to find an element with the text: Saved/)).toBeInTheDocument();
  });

  it('async-and-sockets: an event flushes only after the fake clock reaches the window', async () => {
    const Demo = sockets.demo;
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: 'Emit 1 event' }));
    await user.click(screen.getByRole('button', { name: 'Advance 100 ms' }));
    expect(screen.queryByText(/FLUSH/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Advance 100 ms' }));
    expect(screen.getByText(/FLUSH 1 event/)).toBeInTheDocument();
  });
});
