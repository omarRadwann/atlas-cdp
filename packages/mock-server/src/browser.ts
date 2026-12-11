/**
 * WHAT   Starts the MSW service worker in the browser (dev AND production build).
 * WHY    GitHub Pages has no server. The worker answers `/api/*` calls and the WebSocket
 *        interceptor answers `/ws/*`, so the hosted site works with no back end.
 * TOPIC  MSW browser integration; service worker scope under a base path.
 * HOW    The worker script `mockServiceWorker.js` is copied into `apps/portal/public` by
 *        `msw init`. Under a base path (`/atlas-cdp/`) both its URL and its scope must use
 *        that base, or the worker would not control the app's pages.
 *        Unhandled requests (images, fonts) go to the network.
 * TRADE-OFF  The app must wait for the worker before the first fetch, so start-up is a little slower.
 * SAY IT "We ship the mock server inside the static site; a real API would only change the base URL."
 * SEE    apps/portal/src/main.tsx
 */
import { setupWorker } from 'msw/browser';
import { handlers } from './handlers.ts';

/**
 * Registers the worker and resolves when it is ready to intercept.
 * @example
 * await startMockWorker(import.meta.env.BASE_URL);
 */
export async function startMockWorker(baseUrl: string): Promise<void> {
  const worker = setupWorker(...handlers);
  await worker.start({
    serviceWorker: {
      url: `${baseUrl}mockServiceWorker.js`,
      options: { scope: baseUrl },
    },
    onUnhandledFrame: 'bypass',
    quiet: true,
  });
}
