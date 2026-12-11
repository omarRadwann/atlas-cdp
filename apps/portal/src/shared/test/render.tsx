/**
 * WHAT   `renderWithProviders`: renders the real app (or one route of it) for a test.
 * WHY    Tests should exercise real providers, the real store, the real router and the real
 *        mock back end, so they catch wiring bugs that isolated component tests miss.
 * TOPIC  Integration testing with React Testing Library; dependency injection in tests.
 * HOW    Builds a fresh context (store, query client without retries, i18n), signs in as a
 *        role through the mock API if asked, and renders the app routes in a memory router at
 *        `route`. The realtime client is a `FakeRealtimeClient` unless one is passed.
 *        Returns the RTL result plus `user` (userEvent), `context`, `router` and `realtime`.
 * SAY IT "Integration tests render the real tree with injected fakes only at the edges."
 * SEE    apps/portal/src/test/setup.ts, docs/FOUNDATION-GUIDE.md
 * TRADE-OFF  Rendering the full app is slower than a single component, but it tests the real wiring.
 */
import type { Role } from '@atlas/domain';
import { render, type RenderResult } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { createMemoryRouter, type RouteObject } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { createAppContext, type AppContext } from '@/app/bootstrap.ts';
import { features as allFeatures } from '@/app/features/registry.ts';
import { AppProviders } from '@/app/providers.tsx';
import { createAppRoutes } from '@/app/router.tsx';
import { fetchFlags } from '@/app/store/flags-slice.ts';
import { setLanguage } from '@/app/store/preferences-slice.ts';
import { signIn } from '@/app/store/session-slice.ts';
import type { FeatureManifest } from '../feature/manifest.ts';
import { FakeRealtimeClient } from './fake-realtime-client.ts';

/** Base URL used by tests; MSW handlers match any origin with the `*\/api/...` pattern. */
export const TEST_API_BASE = 'http://localhost/api';

export interface RenderOptions {
  /** Start URL, e.g. '/customers?page=2'. Default '/'. */
  route?: string;
  /** Sign in as this role before rendering. Omit to stay signed out. */
  role?: Role;
  language?: 'en' | 'ar';
  /** Custom routes instead of the full app (e.g. to test one page). */
  routes?: RouteObject[];
  features?: readonly FeatureManifest[];
}

export interface RenderWithProvidersResult extends RenderResult {
  user: UserEvent;
  context: AppContext;
  router: ReturnType<typeof createMemoryRouter>;
  realtime: FakeRealtimeClient;
}

/**
 * Creates a test context without rendering (for hook and store tests).
 * @example const ctx = createTestContext();
 */
export function createTestContext(): AppContext & { realtime: FakeRealtimeClient } {
  const context = createAppContext({
    apiBaseUrl: TEST_API_BASE,
    realtime: { url: 'ws://localhost/ws/events' },
    retry: false,
  });
  const realtime = new FakeRealtimeClient();
  return { ...context, realtime };
}

/**
 * Renders the app routes at `route`, optionally signed in.
 * @example
 * const { user } = await renderWithProviders({ route: '/segments', role: 'marketer' });
 * expect(await screen.findByRole('heading', { name: 'Segments' })).toBeInTheDocument();
 */
export async function renderWithProviders(options: RenderOptions = {}): Promise<RenderWithProvidersResult> {
  const context = createTestContext();
  await context.store.dispatch(fetchFlags());
  if (options.role) await context.store.dispatch(signIn(options.role)).unwrap();
  if (options.language) context.store.dispatch(setLanguage(options.language));
  const routes = options.routes ?? createAppRoutes(options.features ?? allFeatures);
  const router = createMemoryRouter(routes, { initialEntries: [options.route ?? '/'] });
  const result = render(
    <AppProviders context={context}>
      <RouterProvider router={router} />
    </AppProviders>,
  );
  return { ...result, user: userEvent.setup(), context, router, realtime: context.realtime };
}

/**
 * Wraps any element with the app providers (no router), for small component tests.
 * @example render(<MyWidget />, { wrapper: providersWrapper(createTestContext()) })
 */
export function providersWrapper(context: AppContext) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <AppProviders context={context}>{children}</AppProviders>;
  };
}
