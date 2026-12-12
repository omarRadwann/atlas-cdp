/**
 * WHAT   Integration tests for the identity graph pages: open a person, merge with
 *        confirmation, undo the merge, the read-only view, the not-found state and the picker.
 * WHY    The unit tests prove each piece; these prove the pieces are wired together through
 *        the real router, store, query cache and mock back end.
 * TOPIC  Testing with React Testing Library + MSW; testing undo against a real (mock) server.
 * HOW    `renderWithProviders` mounts the app at a URL, signed in as a role. The mock graph is
 *        reset after each test, because merge and split change it.
 *        The selected node comes from the URL (`?node=`), so a test does not need to click
 *        inside the React Flow canvas (jsdom has no layout, so React Flow cannot measure nodes).
 * TRADE-OFF  The graph drawing itself is not checked here (jsdom cannot lay out or paint);
 *        the Playwright spec covers that in a real browser.
 * SAY IT "Integration tests go through the URL, the store and the mock server, not through pixels."
 * SEE    ../routes/NeighbourhoodRoute.tsx, apps/portal/e2e/identity-graph.spec.ts
 */
import { resetIdentityGraph } from '@atlas/mock-server/identity-graph';
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';
import { feature } from '../index.ts';
import { useExplorerStore } from '../store.ts';

// WHY: mount only this feature in the shell, so other features' work in progress cannot
// break these tests.
vi.mock('@/app/features/registry.ts', async () => {
  const mod = await import('../index.ts');
  return { features: [mod.feature], collectFeatures: () => [mod.feature] };
});

const features = [feature];
// Customer cus_000004 is person idn_person_000004. In the mock data this person shares a
// home tablet and a family loyalty card with others, so merge has candidates.
const ROOT = 'idn_person_000004';

afterEach(() => {
  resetIdentityGraph();
  useExplorerStore.getState().reset();
});

describe('identity graph explorer', () => {
  it('opens a person with the selected node in the details panel', async () => {
    await renderWithProviders({ route: `/identity/cus_000004?node=${ROOT}`, role: 'admin', features });
    const heading = await screen.findByRole('heading', { level: 2, name: /\(cus_000004\)/ });
    const name = heading.textContent.replace(' (cus_000004)', '');
    const details = await screen.findByRole('complementary', { name });
    expect(within(details).getByText('cus_000004')).toBeInTheDocument();
    expect(within(details).getByRole('button', { name: 'Merge…' })).toBeEnabled();
    expect(within(details).getByRole('button', { name: 'Split…' })).toBeEnabled();
    // Admin can read personal data, so the masking note is not shown.
    expect(screen.queryByText(/masked/)).not.toBeInTheDocument();
  });

  it('merges after confirmation, then undoes the merge on the server', async () => {
    const { user } = await renderWithProviders({ route: `/identity/cus_000004?node=${ROOT}`, role: 'admin', features });
    await user.click(await screen.findByRole('button', { name: 'Merge…' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('note')).toHaveTextContent(/will be merged into/);
    const personsBefore = useExplorerStore.getState().doc.graph.nodes.filter((n) => n.kind === 'person').length;
    await user.click(within(dialog).getByRole('button', { name: 'Merge' }));

    // The merge is pessimistic: the graph changes after the server says yes.
    const undo = await screen.findByRole('button', { name: /^Undo: Merge / });
    expect(useExplorerStore.getState().doc.graph.nodes.filter((n) => n.kind === 'person')).toHaveLength(
      personsBefore - 1,
    );
    expect(await screen.findByText('Profiles merged')).toBeInTheDocument();

    // Undo is optimistic: the person comes back at once, and the split call follows.
    await user.click(undo);
    expect(useExplorerStore.getState().doc.graph.nodes.filter((n) => n.kind === 'person')).toHaveLength(personsBefore);
    expect(await screen.findByRole('button', { name: /^Redo: Merge / })).toBeEnabled();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    });
    expect(screen.queryByText('Undo failed and was rolled back')).not.toBeInTheDocument();
  });

  it('shows a read-only, masked view to an analyst', async () => {
    await renderWithProviders({ route: `/identity/cus_000004?node=${ROOT}`, role: 'analyst', features });
    await screen.findByRole('heading', { level: 2, name: /\(cus_000004\)/ });
    expect(screen.queryByRole('button', { name: 'Merge…' })).not.toBeInTheDocument();
    expect(screen.getByText('Your role can look but not merge or split.')).toBeInTheDocument();
  });

  it('shows a masking note to a marketer, who cannot read personal data', async () => {
    await renderWithProviders({ route: '/identity/cus_000004', role: 'marketer', features });
    expect(await screen.findByText(/Emails and phones are masked/)).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Details' })).toHaveTextContent('Nothing selected');
  });

  it('shows a not-found state for an unknown customer', async () => {
    await renderWithProviders({ route: '/identity/cus_999999', role: 'admin', features });
    expect(await screen.findByText('No customer with this id.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pick another customer' })).toHaveAttribute('href', '/identity');
  });

  it('validates the customer id in the picker, then opens the graph', async () => {
    const { user, router } = await renderWithProviders({ route: '/identity', role: 'admin', features });
    const input = await screen.findByRole('textbox', { name: 'Customer id' });
    await user.type(input, 'hello');
    await user.click(screen.getByRole('button', { name: 'Open graph' }));
    expect(await screen.findByText(/Use the form cus_/)).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, 'cus_000004');
    await user.click(screen.getByRole('button', { name: 'Open graph' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/identity/cus_000004');
    });
  });
});
