/**
 * WHAT   Smoke tests for the React Flow lesson demos: each one mounts, and the keyboard paths work.
 * TOPIC  Component testing with React Testing Library; testing canvas UIs through their buttons.
 * HOW    jsdom cannot drag or measure, so we test the keyboard path (buttons, status text) and the
 *        pure rules. Dragging is covered by Playwright later.
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import AutoLayoutDemo from './demos/AutoLayoutDemo.tsx';
import ConnectionValidationDemo from './demos/ConnectionValidationDemo.tsx';
import ControlledFlowDemo from './demos/ControlledFlowDemo.tsx';
import CustomNodesDemo from './demos/CustomNodesDemo.tsx';
import PerformanceDemo from './demos/PerformanceDemo.tsx';
import UndoRedoDemo from './demos/UndoRedoDemo.tsx';

describe('React Flow lesson demos', () => {
  it.each([
    ['controlled', ControlledFlowDemo, 'Controlled flow canvas'],
    ['custom nodes', CustomNodesDemo, 'Custom nodes canvas'],
    ['validation', ConnectionValidationDemo, 'Connection validation canvas'],
    ['layout', AutoLayoutDemo, 'Auto layout canvas'],
    ['performance', PerformanceDemo, 'Performance canvas with 100 nodes'],
    ['undo', UndoRedoDemo, 'Undo and redo canvas'],
  ])('%s demo mounts', (_name, Demo, label) => {
    render(<Demo />);
    expect(screen.getByRole('region', { name: label })).toBeInTheDocument();
  });

  it('refuses a cycle through the keyboard path (D -> B)', async () => {
    const user = userEvent.setup();
    render(<ConnectionValidationDemo />);
    expect(screen.getByText(/^Run order:/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try to connect' }));
    expect(screen.getByText(/Refused: B already leads to D/)).toBeInTheDocument();
  });

  it('undoes and redoes an added node', async () => {
    const user = userEvent.setup();
    render(<UndoRedoDemo />);
    const undo = screen.getByRole('button', { name: /Undo/ });
    expect(undo).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Add node' }));
    expect(screen.getByText('Add Step 3')).toBeInTheDocument();
    await user.click(undo);
    expect(screen.queryByText('Add Step 3')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Redo/ }));
    expect(screen.getByText('Add Step 3')).toBeInTheDocument();
  });
});
