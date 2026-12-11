/**
 * WHAT   The MSW WebSocket handler for `/ws/events`.
 * WHY    MSW can intercept WebSocket connections as well as fetch, so the app opens a normal
 *        `new WebSocket(url)` and this handler answers it, in the browser and in Node tests.
 * TOPIC  MSW WebSocket mocking (`ws.link`).
 * HOW    `ws.link('*\/ws/events')` matches the URL on any origin (and under the /atlas-cdp/ base).
 *        `addEventListener('connection', ...)` returns the handler we register.
 *        PITFALL: the link itself is not a handler; register the value returned by addEventListener.
 * SEE    packages/mock-server/src/realtime/simulator.ts
 * TRADE-OFF  MSW intercepts the WebSocket class in the page; it cannot simulate network-level issues like proxies.
 * SAY IT "MSW mocks WebSockets too, so real-time code runs unchanged against the mock."
 */
import { ws, type AnyHandler } from 'msw';
import { acceptConnection } from './simulator.ts';

const events = ws.link('*/ws/events');

export const handlers: AnyHandler[] = [
  events.addEventListener('connection', ({ client }) => {
    acceptConnection(client);
  }),
];
