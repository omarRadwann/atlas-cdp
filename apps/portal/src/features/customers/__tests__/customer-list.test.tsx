/**
 * WHAT   Integration tests for the customer list: accessibility of the table (axe), paging in the
 *        URL, PII masking per role, the error state with retry, and bulk tagging.
 * WHY    These are the list's acceptance checks, run against the real router, store, query client
 *        and mock back end (MSW in Node, zero latency).
 * TOPIC  Integration testing with React Testing Library + MSW; axe-core in component tests.
 */
import { server } from '@atlas/mock-server/node';
import { screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';
import { feature } from '../index.ts';

// WHY: mount only this feature in the shell. Other features are built in parallel and may be
// half-written; this keeps these tests independent of their code (the shell nav reads the registry).
vi.mock('@/app/features/registry.ts', async () => {
  const mod = await import('../index.ts');
  return { features: [mod.feature], collectFeatures: () => [mod.feature] };
});

const features = [feature];

async function expectNoAxeViolations(container: Element) {
  // Colour contrast needs real CSS, which jsdom does not compute; Playwright checks it instead.
  const results = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

describe('customer list (paged mode)', () => {
  it('renders an accessible table with the first page', async () => {
    await renderWithProviders({ route: '/customers', role: 'admin', features });
    const table = await screen.findByRole('table', { name: 'Customers' });
    expect((await within(table).findAllByRole('link')).length).toBe(50);
    expect(screen.getByText('Customers found: 100,000')).toBeInTheDocument();
    // 50 rows + 1 header row.
    expect(within(table).getAllByRole('row')).toHaveLength(51);
    expect(within(table).getByRole('columnheader', { name: /Lifetime value/ })).toBeInTheDocument();
    const main = screen.getByRole('main');
    await expectNoAxeViolations(main);
  });

  it('moves to the next page through the URL', async () => {
    const { user, router } = await renderWithProviders({ route: '/customers', role: 'admin', features });
    await screen.findByRole('table', { name: 'Customers' });
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(router.state.location.search).toBe('?page=2');
    });
    expect(await screen.findByText('cus_000051')).toBeInTheDocument();
  });

  it('sorts on the server when a header is clicked', async () => {
    const { user, router } = await renderWithProviders({ route: '/customers', role: 'admin', features });
    await screen.findByRole('table', { name: 'Customers' });
    await user.click(screen.getByRole('button', { name: /Customer id/ }));
    await waitFor(() => {
      expect(router.state.location.search).toBe('?sort=-id');
    });
    expect(await screen.findByText('cus_100000')).toBeInTheDocument();
  });

  it('masks personal data for a marketer', async () => {
    await renderWithProviders({ route: '/customers', role: 'marketer', features });
    expect(await screen.findByText('Personal data masked')).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Customers' });
    await waitFor(() => {
      expect(within(table).getAllByText(/\*\*\*@/).length).toBeGreaterThan(0);
    });
  });

  it('shows an error with a working retry', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/customers', () => {
        calls++;
        return calls === 1 ? HttpResponse.json({ code: 'boom', message: 'Down' }, { status: 500 }) : undefined;
      }),
    );
    const { user } = await renderWithProviders({ route: '/customers', role: 'viewer', features });
    expect(await screen.findByText('Could not load customers')).toBeInTheDocument();
    expect(screen.getByText('The server answered 500: Down')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('table', { name: 'Customers' })).toBeInTheDocument();
  });

  it('shows the empty state when nothing matches', async () => {
    await renderWithProviders({ route: '/customers?q=cus_9', role: 'viewer', features });
    expect(await screen.findByText('No customers match')).toBeInTheDocument();
  });

  it('bulk-tags the selected rows in one request', async () => {
    let body: unknown = null;
    server.use(
      http.post('*/api/customers/bulk-tag', async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ updated: 2, notFound: [] });
      }),
    );
    const { user } = await renderWithProviders({ route: '/customers', role: 'marketer', features });
    const table = await screen.findByRole('table', { name: 'Customers' });
    const rowBoxes = within(table).getAllByRole('checkbox', { name: 'Select row' });
    const [first, second] = rowBoxes;
    if (!first || !second) throw new Error('expected rows');
    await user.click(first);
    await user.click(second);
    expect(screen.getByText('Selected: 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add tags' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox', { name: /Tags/ }), 'Spring Sale, vip');
    expect(within(dialog).getByText('spring-sale')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add tags' }));

    expect(await screen.findByText('Tags added. Customers updated: 2')).toBeInTheDocument();
    expect(body).toEqual({ ids: ['cus_000001', 'cus_000002'], tags: ['spring-sale', 'vip'] });
    await waitFor(() => {
      expect(screen.getByText('Selected: 0')).toBeInTheDocument();
    });
  });

  it('hides selection and bulk actions from read-only roles', async () => {
    await renderWithProviders({ route: '/customers', role: 'viewer', features });
    const table = await screen.findByRole('table', { name: 'Customers' });
    expect(within(table).getAllByRole('checkbox', { name: 'Select row' })[0]).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Add tags' })).not.toBeInTheDocument();
  });
});
