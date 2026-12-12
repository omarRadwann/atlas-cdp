/**
 * WHAT   Integration tests for the pipelines feature: the list, creating a pipeline, the editor
 *        with the palette, keyboard connecting, undo and save, and roles.
 * WHY    These run the real routes, store, query client and mock back end together, so they catch
 *        wiring mistakes that unit tests of each piece cannot.
 * TOPIC  Integration testing with React Testing Library + MSW; testing a React Flow screen in jsdom.
 * HOW    Mount only this feature, sign in as a role, and drive the UI by roles and labels. All
 *        canvas edits here go through the keyboard path (palette buttons, the Connect form),
 *        which is also the accessible path. Real drag and drop is left to Playwright.
 * TRADE-OFF  jsdom has no layout, so React Flow cannot measure nodes; we test behaviour and
 *        text, never pixel positions.
 * SAY IT "jsdom tests the logic and the accessible path; the browser test covers real dragging."
 * SEE    apps/portal/e2e/pipelines.spec.ts, packages/mock-server/src/pipelines/handlers.ts
 */
import { getPipeline, resetPipelines, resetRuns } from '@atlas/mock-server/pipelines';
import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';
import { feature } from '../index.ts';

// WHY: mount only this feature; other features are built in parallel and may be half-written.
vi.mock('@/app/features/registry.ts', async () => {
  const mod = await import('../index.ts');
  return { features: [mod.feature], collectFeatures: () => [mod.feature] };
});

const features = [feature];

/** Picks an option in one of our Radix selects, found by its label. */
async function chooseOption(user: UserEvent, label: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: label }));
  await user.click(await screen.findByRole('option', { name: option }));
}

afterEach(() => {
  // The global test setup does not know about this feature's mock data, so we reset it here.
  resetPipelines();
  resetRuns();
});

describe('pipeline list', () => {
  it('lists the seed pipelines', async () => {
    await renderWithProviders({ route: '/pipelines', role: 'analyst', features });
    expect(await screen.findByRole('link', { name: /Website to UAE segment/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New pipeline' })).toBeInTheDocument();
  });

  it('is read only for a marketer', async () => {
    await renderWithProviders({ route: '/pipelines', role: 'marketer', features });
    await screen.findByRole('link', { name: /Website to UAE segment/ });
    expect(screen.queryByRole('button', { name: 'New pipeline' })).not.toBeInTheDocument();
    expect(screen.getByText('Read only for your role')).toBeInTheDocument();
  });

  it('creates an empty pipeline and opens it', async () => {
    const { user, router } = await renderWithProviders({ route: '/pipelines', role: 'analyst', features });
    await user.click(await screen.findByRole('button', { name: 'New pipeline' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    expect(await within(dialog).findByText('Please enter a name.')).toBeInTheDocument();

    await user.type(within(dialog).getByRole('textbox', { name: 'Name' }), 'Test flow');
    await user.click(within(dialog).getByRole('radio', { name: 'Empty canvas' }));
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/pipelines\/pip_/);
    });
    expect(await screen.findByRole('toolbar', { name: 'Pipeline tools' })).toBeInTheDocument();
  });

  it('opens pre-filled from the segment link and writes into that segment', async () => {
    const { user, router } = await renderWithProviders({
      route: '/pipelines?segment=Gold%20fans',
      role: 'analyst',
      features,
    });
    const dialog = await screen.findByRole('dialog', { name: 'New pipeline' });
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Feed: Gold fans');
    await user.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/pipelines\/pip_/);
    });
    const id = router.state.location.pathname.split('/').pop() ?? '';
    const segmentNode = getPipeline(id)?.nodes.find((node) => node.kind === 'segment-store');
    expect(segmentNode?.config).toMatchObject({ segmentName: 'Gold fans' });
  });
});

describe('pipeline editor', () => {
  it('adds nodes from the palette, connects them by keyboard, refuses a bad link, undoes and saves', async () => {
    const { user } = await renderWithProviders({ route: '/pipelines/pip_seed1', role: 'analyst', features });
    const palette = await screen.findByRole('region', { name: 'Node palette' });

    // The palette buttons are the keyboard path for "drag a node onto the canvas".
    await user.click(within(palette).getByRole('button', { name: 'Add Webhook' }));
    await user.click(within(palette).getByRole('button', { name: 'Add Web events' }));
    // The newest node is selected, so the side panel shows its settings and the Connect form.
    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveValue('Web events');

    // 1) A wrong link: web events -> segment store (accepts profiles only) is refused, with the reason.
    await chooseOption(user, 'To node', 'UAE shoppers');
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('accepts profiles, not events');

    // 2) A good link: web events -> webhook.
    await chooseOption(user, 'To node', 'Webhook');
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    expect(await screen.findByText('Connected.')).toBeInTheDocument();

    // 3) Undo removes the link (one step), redo brings it back.
    await user.click(screen.getByRole('button', { name: /^Undo: / }));
    expect(screen.getByRole('button', { name: /^Undo: add node/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Redo' }));

    // 4) Save, then the mock server holds the new graph.
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(getPipeline('pip_seed1')?.nodes).toHaveLength(6);
    });
    expect(getPipeline('pip_seed1')?.edges).toHaveLength(4);
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('shows the problems of an invalid pipeline', async () => {
    const { user } = await renderWithProviders({ route: '/pipelines/pip_seed3', role: 'analyst', features });
    await screen.findByRole('toolbar', { name: 'Pipeline tools' });
    await user.click(screen.getByRole('tab', { name: /Problems/ }));
    const panel = await screen.findByRole('tabpanel');
    expect(within(panel).getAllByRole('listitem').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Run' })).toBeDisabled();
  });

  it('shows a not-found state for an unknown id', async () => {
    await renderWithProviders({ route: '/pipelines/pip_missing1', role: 'analyst', features });
    expect(await screen.findByText('This pipeline does not exist.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all pipelines' })).toBeInTheDocument();
  });

  it('opens read only for a marketer', async () => {
    await renderWithProviders({ route: '/pipelines/pip_seed1', role: 'marketer', features });
    await screen.findByRole('toolbar', { name: 'Pipeline tools' });
    expect(screen.queryByRole('region', { name: 'Node palette' })).not.toBeInTheDocument();
    expect(screen.getAllByText('Read only').length).toBeGreaterThan(0);
  });
});
