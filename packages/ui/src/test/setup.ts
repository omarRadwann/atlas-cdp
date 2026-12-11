/**
 * WHAT   Vitest setup for UI component tests.
 * TOPIC  Testing: jest-dom matchers and cleanup.
 * HOW    Adds `toBeInTheDocument` and friends, and unmounts after each test (no globals mode).
 *        jsdom lacks ResizeObserver and pointer capture, which Radix uses; small stubs fill the gap.
 * WHY    Radix needs browser APIs that jsdom lacks; without stubs, tests crash for the wrong reason.
 * SEE    packages/ui/src/test/axe.ts
 * TRADE-OFF  Stubs hide real behaviour (no layout in jsdom); Storybook and Playwright cover the visual side.
 * SAY IT "jsdom is not a browser: stub what is missing and test layout elsewhere."
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => {
  cleanup();
});

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver = ResizeObserverStub;
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};
