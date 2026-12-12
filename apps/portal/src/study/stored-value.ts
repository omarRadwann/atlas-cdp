/**
 * WHAT   `createStoredValue`: a tiny external store for one JSON value in localStorage.
 * WHY    The Study panel keeps three small things across reloads: open or closed, the active
 *        tab, and which "Try it" steps are ticked. Each is client-only and per-device, so it is
 *        not server state (TanStack Query) and not app state (Redux).
 * TOPIC  `useSyncExternalStore`; validating untrusted storage (`unknown` in, typed out).
 * HOW    - `getSnapshot()` reads the raw string every time and re-parses only when it changed,
 *          so it returns the same object while nothing changed (React requires that).
 *        - `set()` writes and notifies; the browser `storage` event syncs other tabs.
 *        - Reading the raw string each time also means `localStorage.clear()` in tests is seen.
 * TRADE-OFF  One storage read per render of a subscriber; it is a fast, synchronous call and the
 *        panel renders rarely. A cache without the read would miss outside changes.
 * SAY IT "localStorage is an external store, so we read it with useSyncExternalStore and a cached snapshot."
 * SEE    apps/portal/src/features/learn/lib/progress.ts (the same idea for lesson progress)
 */
import { useSyncExternalStore } from 'react';

export interface StoredValue<T> {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => T;
  set: (next: T) => void;
}

function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // Blocked storage (privacy mode) must not break the app.
  }
}

/**
 * Creates a store for one value under `key`.
 * @example
 * const panel = createStoredValue('atlas.study.panel.v1', parsePanel, { open: false });
 * panel.set({ open: true });
 */
export function createStoredValue<T>(
  key: string,
  parse: (raw: unknown) => T,
  fallback: T,
  getStorage: () => Storage | null = browserStorage,
): StoredValue<T> {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null = null;
  let cached = fallback;

  const read = (): string | null => {
    try {
      return getStorage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };

  const getSnapshot = (): T => {
    const raw = read();
    if (raw === cachedRaw) return cached;
    cachedRaw = raw;
    if (raw === null) {
      cached = fallback;
      return cached;
    }
    try {
      cached = parse(JSON.parse(raw));
    } catch {
      // PITFALL: storage can hold anything (old versions, manual edits). Never trust it.
      cached = fallback;
    }
    return cached;
  };

  const notify = () => {
    for (const listener of [...listeners]) listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) notify();
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1 && typeof window !== 'undefined') window.addEventListener('storage', onStorage);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
      };
    },
    getSnapshot,
    set(next) {
      try {
        getStorage()?.setItem(key, JSON.stringify(next));
      } catch {
        // Quota or privacy errors: this is a convenience, so keep going.
      }
      notify();
    },
  };
}

/**
 * Reads a stored value in a component; re-renders when it changes.
 * @example const prefs = useStoredValue(panelPrefs);
 */
export function useStoredValue<T>(store: StoredValue<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
