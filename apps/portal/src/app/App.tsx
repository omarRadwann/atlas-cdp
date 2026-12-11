/**
 * WHAT   The root component: providers around the router.
 * TOPIC  Composition; React Router `RouterProvider`.
 * HOW    The router is created once (module scope in main.tsx) and passed in, so it is not
 *        rebuilt on re-render.
 * SEE    apps/portal/src/main.tsx
 * WHY    Keeps main.tsx short and lets tests render the same tree with a memory router.
 * TRADE-OFF  The router is passed in instead of created here, which is one more prop but keeps App pure.
 * SAY IT "The root component only composes providers and the router; it holds no logic."
 */
import { RouterProvider } from 'react-router/dom';
import type { createAppRouter } from './router.tsx';
import type { AppContext } from './bootstrap.ts';
import { AppProviders } from './providers.tsx';

/** The app. @example <App context={ctx} router={router} /> */
export function App({ context, router }: { context: AppContext; router: ReturnType<typeof createAppRouter> }) {
  return (
    <AppProviders context={context}>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
