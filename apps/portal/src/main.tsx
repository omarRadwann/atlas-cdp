/**
 * WHAT   The browser entry point: start the mock back end, build the app, render it.
 * WHY    On GitHub Pages there is no server; the MSW worker must be ready before the first
 *        request, in development AND in the production build.
 * TOPIC  Application start-up; service workers; React 19 `createRoot` + StrictMode.
 * HOW    1. `startMockWorker(BASE_URL)` registers `/atlas-cdp/mockServiceWorker.js`.
 *        2. `createAppContext` wires clients, store, query client and i18n (composition root).
 *        3. `startApp` restores the session and loads flags.
 *        4. Render inside StrictMode (double-invokes effects in dev to expose missing cleanups).
 *        The mock-server import is dynamic, so a real deployment could drop it with one change.
 * SAY IT "We await the mock worker before rendering, so the first fetch is already intercepted."
 * SEE    packages/mock-server/src/browser.ts, apps/portal/src/app/bootstrap.ts
 * TRADE-OFF  Waiting for the worker delays the first paint by a few hundred milliseconds.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App.tsx';
import { createAppContext } from './app/bootstrap.ts';
import { startApp } from './app/bootstrap-start.ts';
import { features } from './app/features/registry.ts';
import { createAppRouter } from './app/router.tsx';
import { realtimeUrl } from './shared/realtime/realtime-client.ts';
import './index.css';

async function main() {
  const base = import.meta.env.BASE_URL;
  const { startMockWorker } = await import('@atlas/mock-server/browser');
  await startMockWorker(base);

  const context = createAppContext({
    apiBaseUrl: `${base}api`,
    realtime: { url: realtimeUrl(base, 'ws/events', window.location) },
    storage: window.localStorage,
    // The Study panel's "This page" filter: the route without the base path.
    getPage: () => window.location.pathname.slice(base.length - 1) || '/',
  });
  startApp(context);
  const router = createAppRouter(features);

  const container = document.getElementById('root');
  if (!container) throw new Error('#root element missing in index.html');
  createRoot(container).render(
    <StrictMode>
      <App context={context} router={router} />
    </StrictMode>,
  );
}

void main();
