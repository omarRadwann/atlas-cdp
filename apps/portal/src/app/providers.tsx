/**
 * WHAT   `AppProviders`: every React provider the app needs, in one component.
 * WHY    The app and the tests must wrap components the same way, or tests lie.
 * TOPIC  Provider pattern; dependency injection; provider order.
 * HOW    Order matters: Redux first (others may read it), then TanStack Query, i18n, the
 *        clients, then Radix direction and tooltip providers. `ThemeSync` writes preferences
 *        to <html>. Query devtools load only in development (lazy import, not in production).
 * SEE    apps/portal/src/app/bootstrap.ts, apps/portal/src/shared/test/render.tsx
 * TRADE-OFF  A deep provider tree is hard to read in devtools; one component keeps it in one place.
 * SAY IT "Tests and the app use the same provider component, so tests cannot drift from production."
 */
import { Direction, TooltipProvider } from '@atlas/ui';
import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { Provider as ReduxProvider } from 'react-redux';
import { ClientsProvider } from '@/shared/api/ClientsProvider.tsx';
import type { AppContext } from './bootstrap.ts';
import { useAppSelector } from './store/hooks.ts';
import { ThemeSync } from './theme/ThemeSync.tsx';

const QueryDevtools = import.meta.env.DEV
  ? lazy(() => import('@tanstack/react-query-devtools').then((m) => ({ default: m.ReactQueryDevtools })))
  : null;

function DirectionFromPreferences({ children }: { children: ReactNode }) {
  const language = useAppSelector((state) => state.preferences.language);
  return <Direction.Provider dir={language === 'ar' ? 'rtl' : 'ltr'}>{children}</Direction.Provider>;
}

/**
 * Wraps children with Redux, Query, i18n, clients, direction and tooltips.
 * @example
 * <AppProviders context={ctx}><RouterProvider router={router} /></AppProviders>
 */
export function AppProviders({ context, children }: { context: AppContext; children: ReactNode }) {
  return (
    <ReduxProvider store={context.store}>
      <QueryClientProvider client={context.queryClient}>
        <I18nextProvider i18n={context.i18n}>
          <ClientsProvider clients={{ http: context.http, realtime: context.realtime, requestLog: context.requestLog }}>
            <DirectionFromPreferences>
              <TooltipProvider delayDuration={300}>
                <ThemeSync />
                {children}
              </TooltipProvider>
            </DirectionFromPreferences>
          </ClientsProvider>
        </I18nextProvider>
        {QueryDevtools ? (
          <Suspense fallback={null}>
            <QueryDevtools buttonPosition="bottom-left" />
          </Suspense>
        ) : null}
      </QueryClientProvider>
    </ReduxProvider>
  );
}
