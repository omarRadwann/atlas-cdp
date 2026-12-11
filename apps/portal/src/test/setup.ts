/**
 * WHAT   Vitest setup for the portal: jest-dom matchers, the MSW Node server, and browser stubs.
 * WHY    Component and integration tests must use the SAME mock back end as the app, with no
 *        artificial latency, and start every test from a clean state.
 * TOPIC  Testing with MSW in Node; test isolation.
 * HOW    - `server.listen` patches fetch; an unhandled request fails the test (no silent network).
 *        - Mock latency is set to 0 so tests are fast and deterministic.
 *        - After each test: unmount, reset handler overrides, flags, settings and storage.
 *        - jsdom lacks matchMedia, ResizeObserver, scrollTo and pointer capture; small stubs fill in.
 * SEE    packages/mock-server/src/node.ts, apps/portal/src/shared/test/render.tsx
 * TRADE-OFF  Global setup is invisible inside each test file; this header documents what it does.
 * SAY IT "Reset all shared state after each test, or tests depend on their order."
 */
import '@testing-library/jest-dom/vitest';
import { resetFlags, resetSettings } from '@atlas/mock-server';
import { server } from '@atlas/mock-server/node';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';

const NO_LATENCY = { latencyMinMs: 0, latencyMaxMs: 0 };

beforeAll(() => {
  resetSettings(NO_LATENCY);
  server.listen({ onUnhandledFrame: 'error' });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  resetFlags();
  resetSettings(NO_LATENCY);
  localStorage.clear();
  document.documentElement.className = '';
  document.documentElement.removeAttribute('dir');
});

afterAll(() => {
  server.close();
});

// --- Browser APIs jsdom does not implement -------------------------------------------
window.matchMedia = (query: string) =>
  // WHY a cast: we stub only the members our code uses, not the deprecated addListener API.
  ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }) as unknown as MediaQueryList;
class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub;
window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};
