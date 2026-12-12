/**
 * WHAT   Integration tests for the segment builder page: keyboard-only nesting, undo, the
 *        live estimate, the 409 conflict flow (keep mine / take theirs), read-only viewers, axe.
 * WHY    These are the phase's acceptance checks, run on the real router, store, query client
 *        and mock back end (MSW in Node, zero latency).
 * TOPIC  Integration testing with React Testing Library + MSW; keyboard accessibility tests;
 *        optimistic concurrency.
 * HOW    Each test renders `/segments/seg_3` as a role. Mock segments are reset after each test,
 *        because the store is module state shared by all tests in this file.
 * TRADE-OFF  Radix Select popups are awkward in jsdom, so tests change rules through buttons,
 *        switches and inputs; the Playwright spec covers the popups in a real browser.
 * SAY IT "Test what the user does (keys, clicks, text they read), not component internals."
 * SEE    apps/portal/src/features/segments/routes/SegmentEditorRoute.tsx, apps/portal/e2e/segments.spec.ts
 */
import { getSegment, resetSegments } from '@atlas/mock-server/segments';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';
import { feature } from '../index.ts';

// WHY: mount only this feature; other features are built in parallel and may be half-written.
vi.mock('@/app/features/registry.ts', async () => {
  const mod = await import('../index.ts');
  return { features: [mod.feature], collectFeatures: () => [mod.feature] };
});

const features = [feature];

afterEach(() => {
  resetSegments();
});

async function openEditor(role: 'marketer' | 'viewer' | 'analyst' = 'marketer') {
  const result = await renderWithProviders({ route: '/segments/seg_3', role, features });
  await screen.findByRole('heading', { level: 1, name: 'Engaged email buyers' });
  return result;
}

async function turnOffAutosave(user: Awaited<ReturnType<typeof openEditor>>['user']) {
  await user.click(screen.getByRole('switch', { name: 'Autosave' }));
}

describe('segment builder', () => {
  it('renders the nested tree accessibly', async () => {
    await openEditor();
    expect(screen.getByRole('region', { name: 'Rule group, level 1' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Rule group, level 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move 2: Lifetime value (AED)' })).toBeInTheDocument();
    const results = await axe.run(screen.getByRole('main'), { rules: { 'color-contrast': { enabled: false } } });
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });

  it('builds a nested rule with the keyboard only, then undoes it', async () => {
    const { user } = await openEditor();
    await turnOffAutosave(user);
    const root = screen.getByRole('region', { name: 'Rule group, level 1' });
    // The root's own footer buttons are the last "Add group" in the tree.
    const addGroupButtons = within(root).getAllByRole('button', { name: 'Add group' });
    const addGroup = addGroupButtons.at(-1);
    if (!addGroup) throw new Error('no Add group button');
    addGroup.focus();
    await user.keyboard('{Enter}');

    // A second level-2 group appeared, holding one rule, and focus moved to its drag handle.
    await waitFor(() => {
      expect(screen.getAllByRole('region', { name: 'Rule group, level 2' })).toHaveLength(2);
    });
    const newHandle = screen.getAllByRole('button', { name: 'Move Rule group, level 2' }).at(-1);
    await waitFor(() => {
      expect(newHandle).toHaveFocus();
    });
    expect(screen.getByTestId('live-announcer')).toHaveTextContent('Rule added.');

    // ArrowUp walks into the previous group: the new group is now nested one level deeper.
    await user.keyboard('{ArrowUp}');
    await waitFor(() => {
      expect(screen.getByTestId('live-announcer')).toHaveTextContent(
        'Moved Rule group, level 2 to position 3 in group level 2.',
      );
    });
    expect(screen.getByRole('region', { name: 'Rule group, level 3' })).toBeInTheDocument();
    // The new rule has no value yet, so the page refuses to save it and says why.
    expect(screen.getByTestId('save-status')).toHaveTextContent('Not saved: fix the rules first.');

    // Ctrl+Z twice: undo the move, then the add.
    await user.keyboard('{Control>}z{/Control}');
    await user.keyboard('{Control>}z{/Control}');
    await waitFor(() => {
      expect(screen.getAllByRole('region', { name: 'Rule group, level 2' })).toHaveLength(1);
    });
    expect(screen.getByTestId('save-status')).toHaveTextContent('All changes saved');
  });

  it("removes a rule and puts focus on the group's Add rule button", async () => {
    const { user } = await openEditor();
    await turnOffAutosave(user);
    await user.click(screen.getByRole('button', { name: 'Remove 2: Lifetime value (AED)' }));
    expect(screen.queryByRole('button', { name: /Lifetime value/ })).not.toBeInTheDocument();
    const level2 = screen.getByRole('region', { name: 'Rule group, level 2' });
    await waitFor(() => {
      expect(within(level2).getByRole('button', { name: 'Add rule' })).toHaveFocus();
    });
  });

  it('shows the audience estimate from the mock server', async () => {
    await openEditor();
    await waitFor(() => {
      expect(screen.getByTestId('estimate-value')).toHaveTextContent(/customers/);
    });
  });

  it('saves on the button and bumps the version', async () => {
    const { user } = await openEditor();
    await turnOffAutosave(user);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), ' 2');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.getByTestId('save-status')).toHaveTextContent('All changes saved');
    });
    expect(screen.getByText('Version 3')).toBeInTheDocument();
    expect(getSegment('seg_3')?.name).toBe('Engaged email buyers 2');
  });

  it('on a 409, "Keep mine" overwrites the teammate\'s version', async () => {
    const { user } = await openEditor();
    await turnOffAutosave(user);
    await user.click(screen.getByRole('button', { name: "Simulate a teammate's edit" }));
    await screen.findByText('A teammate saved version 3.');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), ' (mine)');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const dialog = await screen.findByRole('dialog', { name: 'Someone else saved this segment' });
    await user.click(within(dialog).getByRole('button', { name: 'Keep mine' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(getSegment('seg_3')?.name).toBe('Engaged email buyers (mine)');
    expect(getSegment('seg_3')?.version).toBe(4);
    expect(screen.getByText('Version 4')).toBeInTheDocument();
  });

  it('on a 409, "Take theirs" drops local changes and loads the server copy', async () => {
    const { user } = await openEditor();
    await turnOffAutosave(user);
    await user.click(screen.getByRole('button', { name: "Simulate a teammate's edit" }));
    await screen.findByText('A teammate saved version 3.');
    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.type(name, ' (mine)');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const dialog = await screen.findByRole('dialog', { name: 'Someone else saved this segment' });
    await user.click(within(dialog).getByRole('button', { name: 'Take theirs' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(name).toHaveValue('Engaged email buyers');
    expect(screen.getByText('Version 3')).toBeInTheDocument();
    expect(screen.getByTestId('save-status')).toHaveTextContent('All changes saved');
    // The teammate flipped the root to OR; we now show their tree.
    expect(getSegment('seg_3')?.root.op).toBe('or');
  });

  it('shows viewers a read-only summary without editing controls', async () => {
    await openEditor('viewer');
    expect(screen.getByText(/Editing needs the segments:write permission/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add rule' })).not.toBeInTheDocument();
  });

  it('links to a new pipeline that feeds this segment, for roles that may create pipelines', async () => {
    await openEditor('analyst');
    expect(screen.getByRole('link', { name: 'Feed from a pipeline' })).toHaveAttribute(
      'href',
      '/pipelines?segment=Engaged+email+buyers',
    );
    cleanup();
    await openEditor('marketer');
    expect(screen.queryByRole('link', { name: 'Feed from a pipeline' })).not.toBeInTheDocument();
  });

  it('shows a not-found state for an unknown id', async () => {
    await renderWithProviders({ route: '/segments/seg_missing', role: 'marketer', features });
    expect(await screen.findByText('This segment does not exist')).toBeInTheDocument();
  });
});
