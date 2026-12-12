/**
 * WHAT   Tests for intent prefetch: `preloadRoute` and the home page cards that use it.
 * WHY    `<Link prefetch="intent">` silently did nothing in data-router mode. These tests prove
 *        that hovering or focusing a product link now starts loading that product's route code.
 * TOPIC  Testing code splitting without a bundler: a `lazy` function is just a spy.
 * HOW    Hand-made route trees with `vi.fn()` as `lazy`. The page test mounts the real app with
 *        one fake feature (registry mocked) and hovers its card link.
 * TRADE-OFF  We check that `lazy` is called, not that the browser fetched a chunk; the dev and
 *        preview builds show the chunk request in the network panel.
 * SAY IT "A lazy route is a function; prefetch is calling it early."
 * SEE    ./preload-route.ts, apps/portal/src/shell/pages/HomePage.tsx
 */
import { screen, waitFor } from '@testing-library/react';
import type { RouteObject } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/shared/test/render.tsx';
import { preloadRoute } from './preload-route.ts';

function page() {
  return Promise.resolve({ Component: () => null });
}

// WHY vi.hoisted + vi.mock: the nav and the home page read the feature registry module, so the
// test swaps it for one fake feature whose `lazy` is a spy.
const fake = vi.hoisted(() => ({ lazy: vi.fn(() => Promise.resolve({ Component: () => null })) }));
vi.mock('@/app/features/registry.ts', async () => {
  const { defineFeature: define } = await import('./manifest.ts');
  const { Box: icon } = await import('lucide-react');
  const feature = define({
    id: 'customers',
    titleKey: 'customers:title',
    descriptionKey: 'customers:description',
    icon,
    path: '/customers',
    requiredPermission: 'customers:read',
    navOrder: 1,
    routes: [{ path: 'customers', lazy: fake.lazy }],
  });
  return { features: [feature], collectFeatures: () => [feature] };
});

describe('preloadRoute', () => {
  it('calls the lazy function of every matched route, once', async () => {
    const list = vi.fn(page);
    const detail = vi.fn(page);
    const other = vi.fn(page);
    const routes: RouteObject[] = [
      {
        path: 'things',
        children: [
          { index: true, lazy: list },
          { path: ':id', lazy: detail },
        ],
      },
      { path: 'other', lazy: other },
    ];
    await preloadRoute(routes, '/things/42');
    await preloadRoute(routes, '/things/42');
    expect(detail).toHaveBeenCalledTimes(1);
    expect(list).not.toHaveBeenCalled();
    expect(other).not.toHaveBeenCalled();
  });

  it('tries again after a failed load', async () => {
    const flaky = vi.fn().mockRejectedValueOnce(new Error('offline')).mockImplementation(page);
    const routes: RouteObject[] = [{ path: 'x', lazy: flaky }];
    await preloadRoute(routes, '/x');
    await preloadRoute(routes, '/x');
    expect(flaky).toHaveBeenCalledTimes(2);
  });

  it('supports the object form of lazy', async () => {
    const Component = vi.fn(() => Promise.resolve(() => null));
    const routes: RouteObject[] = [{ path: 'y', lazy: { Component } }];
    await preloadRoute(routes, '/y');
    expect(Component).toHaveBeenCalledTimes(1);
  });
});

describe('home page intent prefetch', () => {
  it('preloads a product when its link is hovered', async () => {
    const { features } = await import('@/app/features/registry.ts');
    const { user } = await renderWithProviders({ role: 'admin', features });
    const link = await screen.findByRole('link', { name: /^Open / });
    expect(fake.lazy).not.toHaveBeenCalled();
    await user.hover(link);
    await waitFor(() => {
      expect(fake.lazy).toHaveBeenCalledTimes(1);
    });
  });
});
