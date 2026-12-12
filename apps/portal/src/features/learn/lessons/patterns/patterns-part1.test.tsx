/**
 * WHAT   Behaviour tests for the first six pattern demos (strategy, adapter, observer,
 *        factory-registry, composite, visitor).
 * WHY    The shared smoke test only proves "renders". These prove the demo does what the lesson says.
 * TOPIC  Testing: user-event against live demos.
 * HOW    Import each lesson's demo, click like a user, and read the visible result.
 * TRADE-OFF  Text-based assertions are a little brittle; they match the strings in the demos.
 * SAY IT "Test what the reader sees: click, then read the result."
 * SEE    apps/portal/src/features/learn/lessons/_shared-2g/lessons-2g.test.tsx
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import adapter from './adapter.lesson.tsx';
import composite from './composite.lesson.tsx';
import factoryRegistry from './factory-registry.lesson.tsx';
import observer from './observer.lesson.tsx';
import visitor from './visitor.lesson.tsx';

afterEach(() => {
  cleanup();
});

describe('patterns part 1: demos', () => {
  it('adapter: the same consumer shows messages from both transports', async () => {
    const user = userEvent.setup();
    const Demo = adapter.demo;
    render(<Demo />);
    await user.click(screen.getByRole('button', { name: /Push message/ }));
    expect(screen.getByText(/#1: callback hello 1/)).toBeInTheDocument();
    await user.click(screen.getByRole('switch'));
    await user.click(screen.getByRole('button', { name: /Push message/ }));
    expect(screen.getByText(/#1: event hello 1/)).toBeInTheDocument();
  });

  it('observer: a clean widget unsubscribes, a leaky one does not', async () => {
    const user = userEvent.setup();
    const Demo = observer.demo;
    render(<Demo />);
    const count = () => screen.getByText(/Live subscribers/).nextElementSibling?.textContent;
    await user.click(screen.getByRole('button', { name: 'Add clean widget' }));
    await user.click(screen.getByRole('button', { name: 'Add leaky widget' }));
    expect(count()).toBe('3');
    await user.click(screen.getByRole('button', { name: 'Remove clean widget 1' }));
    expect(count()).toBe('2');
    await user.click(screen.getByRole('button', { name: 'Remove leaky widget 2' }));
    expect(count()).toBe('2');
    await user.click(screen.getByRole('button', { name: 'Emit message' }));
    expect(screen.getByText(/-> leaky 2/)).toBeInTheDocument();
  });

  it('factory-registry: a registered kind appears in the palette', async () => {
    const user = userEvent.setup();
    const Demo = factoryRegistry.demo;
    render(<Demo />);
    expect(screen.queryByRole('button', { name: 'Add Delay' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Register "Delay"' }));
    await user.click(screen.getByRole('button', { name: 'Add Delay' }));
    expect(screen.getByText('Waits 15 minutes')).toBeInTheDocument();
  });

  it('composite: adding a nested group raises depth', async () => {
    const user = userEvent.setup();
    const Demo = composite.demo;
    render(<Demo />);
    const depth = () => screen.getByText('depth(root)').nextElementSibling?.textContent;
    expect(depth()).toBe('2');
    await user.click(screen.getByRole('button', { name: 'Add nested group to group 3' }));
    expect(depth()).toBe('3');
  });

  it('visitor: changing a value changes the text and the query', async () => {
    const user = userEvent.setup();
    const Demo = visitor.demo;
    render(<Demo />);
    const input = screen.getByLabelText(/country is/);
    await user.clear(input);
    await user.type(input, 'SA');
    // WHY textContent: the outputs are highlighted code, so the text is split across token spans.
    const demoText = screen.getByRole('region', { name: 'Three walkers, one tree' }).textContent;
    expect(demoText).toMatch(/country is SA AND/);
    expect(demoText).toMatch(/country = 'SA'/);
  });
});
