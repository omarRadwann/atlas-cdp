/**
 * WHAT   Integration tests for Customer 360: the optimistic consent switch and its ROLLBACK,
 *        panels that fail on their own, and the read-only view for roles without write access.
 * WHY    Optimistic updates are easy to get almost right. The test proves three moments:
 *        the switch moves at once, it moves back when the server fails, and the user is told.
 * TOPIC  Testing optimistic UI with RTL + MSW; controlling server timing with a deferred promise.
 */
import { server } from '@atlas/mock-server/node';
import { screen, waitFor, within } from '@testing-library/react';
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

/** A promise we resolve by hand, so the test decides WHEN the server answers. */
function deferred() {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

describe('Customer 360', () => {
  it('renders every panel for one customer', async () => {
    await renderWithProviders({ route: '/customers/cus_000042', role: 'analyst', features });
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Identifiers' })).toBeInTheDocument();
    const timeline = await screen.findByRole('region', { name: 'Event timeline' });
    expect(await within(timeline).findByRole('button', { name: 'Show more events' })).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /Bar chart of events per week/ })).toBeInTheDocument();
  });

  it('flips a consent switch at once and rolls it back when the save fails', async () => {
    const gate = deferred();
    server.use(
      http.patch('*/api/customers/:id', async () => {
        await gate.promise;
        return HttpResponse.json({ code: 'unavailable', message: 'Try later' }, { status: 503 });
      }),
    );
    const { user } = await renderWithProviders({ route: '/customers/cus_000050', role: 'marketer', features });
    const consent = await screen.findByRole('region', { name: 'Consent' });
    const sms = await within(consent).findByRole('switch', { name: 'SMS messages' });
    const before = sms.getAttribute('aria-checked');
    const flipped = before === 'true' ? 'false' : 'true';

    await user.click(sms);
    // 1. Optimistic: the switch moved before the server answered.
    expect(sms).toHaveAttribute('aria-checked', flipped);

    gate.release();
    // 2. Rollback: the server failed, so the switch goes back.
    await waitFor(() => {
      expect(sms).toHaveAttribute('aria-checked', before ?? 'false');
    });
    // 3. The user is told what happened.
    expect(await screen.findByText('Could not save "SMS messages". The switch was put back.')).toBeInTheDocument();
  });

  it('keeps the new value when the save succeeds', async () => {
    const { user } = await renderWithProviders({ route: '/customers/cus_000051', role: 'admin', features });
    const consent = await screen.findByRole('region', { name: 'Consent' });
    const ads = await within(consent).findByRole('switch', { name: 'Personalised ads' });
    const flipped = ads.getAttribute('aria-checked') === 'true' ? 'false' : 'true';
    await user.click(ads);
    expect(ads).toHaveAttribute('aria-checked', flipped);
    // After the refetch the server's stored value is the same.
    await waitFor(() => {
      expect(ads).toHaveAttribute('aria-checked', flipped);
    });
  });

  it('lets one panel fail while the others load, and retries it', async () => {
    let calls = 0;
    server.use(
      http.get('*/api/customers/:id/activity', () => {
        calls++;
        return calls === 1 ? HttpResponse.json({ code: 'boom', message: 'Down' }, { status: 500 }) : undefined;
      }),
    );
    const { user } = await renderWithProviders({ route: '/customers/cus_000052', role: 'viewer', features });
    const activity = await screen.findByRole('region', { name: 'Activity' });
    expect(await within(activity).findByText('Could not load Activity')).toBeInTheDocument();
    // The profile still rendered.
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    await user.click(within(activity).getByRole('button', { name: 'Try again' }));
    expect(await within(activity).findByRole('img', { name: /Bar chart/ })).toBeInTheDocument();
  });

  it('shows a not-found message for an unknown id', async () => {
    await renderWithProviders({ route: '/customers/cus_999999', role: 'viewer', features });
    expect((await screen.findAllByText('This customer does not exist.')).length).toBeGreaterThan(0);
  });

  it('disables consent switches for a viewer', async () => {
    await renderWithProviders({ route: '/customers/cus_000053', role: 'viewer', features });
    const consent = await screen.findByRole('region', { name: 'Consent' });
    expect(await within(consent).findByRole('switch', { name: 'Email marketing' })).toBeDisabled();
    expect(within(consent).getByText('Your role can view consent but not change it.')).toBeInTheDocument();
  });
});
