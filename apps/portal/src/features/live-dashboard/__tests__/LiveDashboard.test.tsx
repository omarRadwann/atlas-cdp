/**
 * WHAT   Integration tests for the /live page: the real app, router, query client and mock
 *        API, with a fake realtime client and a fake chart library.
 * WHY    They prove the wiring: summary and history load through MSW, socket events reach
 *        the feed through the batcher, URL state drives naive mode, pause holds the store,
 *        errors show an error state, and charts get "only the changed series" updates.
 * TOPIC  Integration testing with React Testing Library + MSW; `vi.mock` for a canvas library
 *        (jsdom has no canvas); `vi.hoisted` to share fakes with a mock factory.
 * HOW    `renderWithProviders({ route: '/live' })` signs in and renders the full app.
 *        `realtime.emit('events', payload)` plays the server. Real timers: the batch flushes
 *        on the next animation frame, so assertions use `findBy` / `waitFor`.
 */
import type { CustomerEvent } from '@atlas/domain';
import { server } from '@atlas/mock-server/node';
import { act, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';

const charts = vi.hoisted(() => ({
  setOptionCalls: [] as unknown[],
}));

vi.mock('../charts/echarts.ts', () => ({
  createChart: () => ({
    setOption: (option: unknown) => {
      charts.setOptionCalls.push(option);
    },
    resize: () => undefined,
    dispose: () => undefined,
  }),
}));

// WHY: mount only this feature in the app shell. Other features' routes are not needed here,
// and this keeps the test independent of their code.
vi.mock('@/app/features/registry.ts', async () => {
  const { feature } = await import('../index.ts');
  return { features: [feature], collectFeatures: () => [feature] };
});

function liveEvent(i: number): CustomerEvent {
  return {
    id: `live_test_${i}`,
    customerId: 'cus_000042' as CustomerEvent['customerId'],
    type: i % 2 === 0 ? 'purchase' : 'page_view',
    channel: 'mobile',
    city: 'Riyadh',
    occurredAt: new Date().toISOString(),
    properties: i % 2 === 0 ? { amount: 250, currency: 'AED' } : {},
  };
}

describe('Live dashboard page', () => {
  it('loads the summary, history and live events, and streams only the changed series', async () => {
    const { realtime } = await renderWithProviders({ route: '/live', role: 'viewer' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Live dashboard' })).toBeInTheDocument();

    // Server state through MSW: the KPI tiles and the city table.
    expect(await screen.findByRole('heading', { name: 'Active profiles' })).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: /Top cities by events/ });
    expect(within(table).getAllByRole('row').length).toBeGreaterThan(1);

    // History: 3,600 raw points for one hour, downsampled to the default width of 600.
    expect(await screen.findByText('Points in: 3,600 · points drawn: 600')).toBeInTheDocument();

    // Live stream: the fake socket delivers 5 events; the batcher flushes on the next frame.
    expect(screen.getAllByText('Waiting for the first events…').length).toBeGreaterThan(0);
    act(() => {
      for (let i = 0; i < 5; i++) realtime.emit('events', liveEvent(i));
    });
    expect(await screen.findByText('Newest first. Showing 5 events.')).toBeInTheDocument();

    // The line chart was updated with ONLY its series (no axes, no styles).
    await waitFor(() => {
      const streamed = charts.setOptionCalls.filter(
        (o) => JSON.stringify(o).includes('"id":"rate"') && !JSON.stringify(o).includes('xAxis'),
      );
      expect(streamed.length).toBeGreaterThan(0);
    });
  });

  it('switches to naive mode through the URL and pauses with the store hold', async () => {
    const { user, router, realtime } = await renderWithProviders({ route: '/live', role: 'analyst' });
    const naive = await screen.findByRole('switch', { name: 'Naive mode' });
    await user.click(naive);
    expect(router.state.location.search).toBe('?naive=1');
    expect(await screen.findByText('Naive')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Pause dashboard' }));
    expect(await screen.findByText(/Dashboard paused/)).toBeInTheDocument();
    act(() => {
      realtime.emit('events', liveEvent(1));
      realtime.emit('events', liveEvent(2));
    });
    // Held: the feed did not redraw.
    expect(screen.queryByText(/Showing 2 events/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Resume dashboard' }));
    expect(await screen.findByText('Caught up on 2 events that arrived while paused or hidden.')).toBeInTheDocument();
    expect(await screen.findByText('Newest first. Showing 2 events.')).toBeInTheDocument();
  });

  it('shows the reconnecting banner and a resync note', async () => {
    const { realtime } = await renderWithProviders({ route: '/live', role: 'viewer' });
    await screen.findByRole('heading', { level: 1, name: 'Live dashboard' });
    act(() => {
      realtime.setStatus('reconnecting');
    });
    expect(await screen.findByText(/Connection lost/)).toBeInTheDocument();
    act(() => {
      realtime.setStatus('open');
      realtime.emitSnapshot('events', { totalEvents: 3, byChannel: {}, byType: {}, recent: [] });
      realtime.emit('events', liveEvent(1));
    });
    await screen.findByText('Newest first. Showing 1 events.');
    act(() => {
      realtime.emitSnapshot('events', { totalEvents: 9, byChannel: {}, byType: {}, recent: [liveEvent(7)] });
    });
    expect(await screen.findByText(/Resynced from a server snapshot/)).toBeInTheDocument();
    expect(screen.queryByText(/Connection lost/)).not.toBeInTheDocument();
  });

  it('shows error states with retry when the summary fails', async () => {
    server.use(
      http.get('*/api/metrics/summary', () => HttpResponse.json({ code: 'boom', message: 'Down' }, { status: 500 })),
    );
    await renderWithProviders({ route: '/live?range=24h', role: 'viewer' });
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((a) => a.textContent.includes('Could not load the summary'))).toBe(true);
    expect(screen.getAllByRole('button', { name: 'Try again' }).length).toBeGreaterThan(0);
    // The history still works for the range from the URL: 8,640 points for 24 hours.
    expect(await screen.findByText('Points in: 8,640 · points drawn: 600')).toBeInTheDocument();
  });

  it('renders in Arabic, with numbers formatted by Intl for the ar locale', async () => {
    await renderWithProviders({ route: '/live', role: 'viewer', language: 'ar' });
    expect(await screen.findByRole('heading', { level: 1, name: 'لوحة المتابعة المباشرة' })).toBeInTheDocument();
    expect(
      await screen.findByText(
        'النقاط الواردة: ' +
          new Intl.NumberFormat('ar').format(3600) +
          ' · النقاط المرسومة: ' +
          new Intl.NumberFormat('ar').format(600),
      ),
    ).toBeInTheDocument();
  });
});
