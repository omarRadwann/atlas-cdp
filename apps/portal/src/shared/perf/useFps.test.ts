/**
 * WHAT   Tests for `useFps`: off, hidden tab, and back to visible.
 * WHY    A hidden tab once showed "1 FPS" while the layout ran fine. The hook must say
 *        `'hidden'` instead of a number while the tab is in the background.
 * TOPIC  Testing a hook that reads a browser API (`document.visibilityState`) with `renderHook`.
 * HOW    jsdom lets us redefine `document.visibilityState` and fire `visibilitychange`.
 * TRADE-OFF  We do not check real frame counts here (jsdom has no painting); the meter itself is
 *        tested through the live dashboard tests with injected time.
 * SAY IT "Fake the browser state, fire the event, and check what the hook returns."
 * SEE    ./useFps.ts
 */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useFps } from './useFps.ts';

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

afterEach(() => {
  setVisibility('visible');
});

describe('useFps', () => {
  it('returns null when disabled', () => {
    const { result } = renderHook(() => useFps(false));
    expect(result.current).toBeNull();
  });

  it('returns null (not measured yet) while visible, then "hidden" when the tab is hidden', () => {
    const { result } = renderHook(() => useFps(true));
    expect(result.current).toBeNull();

    setVisibility('hidden');
    expect(result.current).toBe('hidden');

    setVisibility('visible');
    // A fresh measurement starts; no stale number from before the tab was hidden.
    expect(result.current).toBeNull();
  });

  it('returns null, not "hidden", when disabled in a hidden tab', () => {
    setVisibility('hidden');
    const { result } = renderHook(() => useFps(false));
    expect(result.current).toBeNull();
  });
});
