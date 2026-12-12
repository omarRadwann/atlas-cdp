/**
 * WHAT   `useThemeColors`: the current design-token colours (background, text, border,
 *        primary) as plain strings, updated when the theme or brand colour changes.
 * WHY    A canvas cannot use CSS classes; it needs real colour strings. Those come from CSS
 *        variables, which change when the user switches to dark mode or picks a brand colour.
 * TOPIC  `useSyncExternalStore` for a non-React source (the DOM); MutationObserver;
 *        a cached snapshot so React does not loop.
 * HOW    `subscribe` watches the `class` and `style` attributes of <html> (dark mode adds a
 *        class; the brand colour is set as an inline CSS variable). `getSnapshot` reads the
 *        variables with getComputedStyle and returns the SAME object while nothing changed.
 * TRADE-OFF  getComputedStyle forces a style calculation; we call it only on change, not per frame.
 * SAY IT "useSyncExternalStore lets React read the DOM's theme safely; the snapshot must be cached."
 * SEE    apps/portal/src/app/theme/ThemeSync.tsx, learn/react-internals/use-sync-external-store
 */
import { useSyncExternalStore } from 'react';

export interface ThemeColors {
  readonly dark: boolean;
  readonly background: string;
  readonly foreground: string;
  readonly muted: string;
  readonly border: string;
  readonly primary: string;
}

const FALLBACK: ThemeColors = {
  dark: false,
  background: '#ffffff',
  foreground: '#0f172a',
  muted: '#475569',
  border: '#cbd5e1',
  primary: '#4f46e5',
};

let cached: ThemeColors = FALLBACK;
let cachedKey = '';

function read(): ThemeColors {
  if (typeof document === 'undefined') return FALLBACK;
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const value = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const next: ThemeColors = {
    dark: root.classList.contains('dark'),
    background: value('--background', FALLBACK.background),
    foreground: value('--foreground', FALLBACK.foreground),
    muted: value('--muted-foreground', FALLBACK.muted),
    border: value('--input', FALLBACK.border),
    primary: value('--primary', FALLBACK.primary),
  };
  const key = JSON.stringify(next);
  // PITFALL: returning a new object every time makes useSyncExternalStore re-render forever.
  if (key !== cachedKey) {
    cachedKey = key;
    cached = next;
  }
  return cached;
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
  return () => {
    observer.disconnect();
  };
}

/**
 * The current theme colours.
 * @example const colors = useThemeColors(); ctx.fillStyle = colors.background;
 */
export function useThemeColors(): ThemeColors {
  return useSyncExternalStore(subscribe, read, () => FALLBACK);
}
