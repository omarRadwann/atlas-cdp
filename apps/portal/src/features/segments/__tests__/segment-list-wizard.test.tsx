/**
 * WHAT   Integration tests for the segment list (search, optimistic delete with rollback,
 *        permissions) and the create wizard (per-step validation, rules, review, create).
 * WHY    These cover the phase's list and wizard acceptance checks end to end in jsdom:
 *        real router, store, query client and mock back end (MSW, zero latency).
 * TOPIC  Integration testing; optimistic updates and rollback; multi-step forms.
 * HOW    Render a route as a role, act like a user, then read the screen and the mock store.
 *        A failing delete is forced with `server.use(...)`, which the global setup resets.
 * TRADE-OFF  The wizard test walks every step, so it is long; one long test is clearer here
 *        than four tests that each re-walk the earlier steps.
 * SAY IT "An optimistic update must be tested on both paths: success and rollback."
 * SEE    apps/portal/src/features/segments/routes/SegmentListRoute.tsx,
 *        apps/portal/src/features/segments/routes/SegmentWizardRoute.tsx
 */
import { server } from '@atlas/mock-server/node';
import { getSegment, resetSegments } from '@atlas/mock-server/segments';
import { screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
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

describe('segment list', () => {
  it('lists the saved segments and filters them by search', async () => {
    const { user, router } = await renderWithProviders({ route: '/segments', role: 'marketer', features });
    const table = await screen.findByRole('table', { name: 'Saved segments' });
    expect(within(table).getAllByRole('link')).toHaveLength(3);
    expect(screen.getByRole('link', { name: /New segment/ })).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search segments' }), 'zzz');
    expect(await screen.findByText('No segments match "zzz"')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?q=zzz');
  });

  it('deletes optimistically after confirmation', async () => {
    const { user } = await renderWithProviders({ route: '/segments', role: 'marketer', features });
    await screen.findByRole('table', { name: 'Saved segments' });
    await user.click(screen.getByRole('button', { name: 'Delete Lapsed app users' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this segment?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /Lapsed app users/ })).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Segment deleted')).toBeInTheDocument();
    expect(getSegment('seg_2')).toBeNull();
  });

  it('puts the row back and explains when the delete fails', async () => {
    server.use(
      http.delete('*/api/segments/:id', () =>
        HttpResponse.json({ code: 'boom', message: 'Server is down' }, { status: 500 }),
      ),
    );
    const { user } = await renderWithProviders({ route: '/segments', role: 'marketer', features });
    await screen.findByRole('table', { name: 'Saved segments' });
    await user.click(screen.getByRole('button', { name: 'Delete Lapsed app users' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete this segment?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('The change was undone')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Lapsed app users/ })).toBeInTheDocument();
    expect(getSegment('seg_2')).not.toBeNull();
  });

  it('hides write actions from viewers', async () => {
    await renderWithProviders({ route: '/segments', role: 'viewer', features });
    await screen.findByRole('table', { name: 'Saved segments' });
    expect(screen.queryByRole('link', { name: /New segment/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument();
  });
});

describe('create wizard', () => {
  it('validates each step and creates the segment', async () => {
    const { user, router } = await renderWithProviders({ route: '/segments/new', role: 'marketer', features });
    await screen.findByRole('heading', { level: 1, name: 'Create segment' });

    // Step 1: a one-letter name is refused with a message next to the field.
    const name = screen.getByRole('textbox', { name: /Name/ });
    await user.type(name, 'A');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Enter a name with at least 2 characters.')).toBeInTheDocument();
    await user.type(name, 'bu Dhabi app fans');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Step 2: an empty group cannot continue; add a rule and choose a value.
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: /Step 2 of 4/ })).toHaveFocus();
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Fix the highlighted rules before you continue.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add rule' }));
    await user.click(await screen.findByRole('button', { name: 'Values for City: Choose values' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Abu Dhabi' }));
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Step 3: keep the default schedule. Step 4: review shows the rules in words.
    await screen.findByRole('heading', { level: 2, name: /Step 3 of 4/ });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('heading', { level: 2, name: /Step 4 of 4/ });
    expect(screen.getByTestId('review-summary')).toHaveTextContent(/Abu Dhabi/);

    await user.click(screen.getByRole('button', { name: 'Create segment' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toMatch(/^\/segments\/seg_/);
    });
    expect(await screen.findByText('Segment "Abu Dhabi app fans" created')).toBeInTheDocument();
    const id = router.state.location.pathname.split('/').at(-1) ?? '';
    expect(getSegment(id)?.root.children).toHaveLength(1);
  });

  it('is forbidden for viewers', async () => {
    await renderWithProviders({ route: '/segments/new', role: 'viewer', features });
    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 1, name: 'Create segment' })).not.toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });
});
