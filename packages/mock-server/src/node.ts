/**
 * WHAT   The same mock handlers as a Node server, for Vitest tests.
 * WHY    Tests should use the exact mocks the app uses, so a test and the demo cannot disagree.
 * TOPIC  Testing with MSW in Node (`setupServer`).
 * HOW    `setupServer` patches fetch and WebSocket in the test process. Tests turn latency off
 *        and reset state between cases (see `apps/portal/src/test/setup.ts`).
 * SEE    packages/mock-server/src/handlers.ts
 * TRADE-OFF  Node interception differs a little from the service worker; the e2e test covers the browser path.
 * SAY IT "One set of handlers serves the browser, unit tests and e2e tests."
 */
import { setupServer } from 'msw/node';
import { handlers } from './handlers.ts';

/** The shared MSW server for tests. @example server.use(http.get('*\/api/x', () => ...)) */
export const server = setupServer(...handlers);
