/**
 * WHAT   Lesson progress (which lessons are done), kept in localStorage, as a tiny external store.
 * WHY    Progress must survive a reload and stay in sync between two open tabs. It is not server
 *        state and not global app state, so it does not belong in TanStack Query or Redux.
 * TOPIC  `useSyncExternalStore`: subscribing React to a store that React does not own.
 * HOW    The store has the three things `useSyncExternalStore` needs:
 *        - `subscribe(listener)`: call the listener when data changes (our own writes and the
 *          browser `storage` event from other tabs); return an unsubscribe function.
 *        - `getSnapshot()`: return the current value. It MUST return the same object while the
 *          data has not changed, so we cache the parsed Set by the raw string.
 *        - writes go through `toggle`/`setDone`, which save and then notify.
 * TRADE-OFF  localStorage is synchronous and per-device. A signed-in product would save progress
 *        on the server; this study app has no real back end.
 * SAY IT "An external store plus useSyncExternalStore gives tear-free reads of data React does not own."
 * SEE    learn/react-internals/use-sync-external-store, apps/portal/src/features/learn/hooks/useProgress.ts
 */
import { PROGRESS_STORAGE_KEY } from '../config.ts';

export interface ProgressStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => ReadonlySet<string>;
  setDone: (lessonId: string, done: boolean) => void;
}

const EMPTY: ReadonlySet<string> = new Set();

/** Reads and validates the saved list. `unknown` in, a Set of strings out. */
function parse(raw: string | null): ReadonlySet<string> {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? new Set(value.filter((item): item is string => typeof item === 'string')) : EMPTY;
  } catch {
    // PITFALL: storage can hold anything (old versions, manual edits). Never trust it.
    return EMPTY;
  }
}

/**
 * Creates a progress store over a Storage (localStorage in the app, a fake in tests).
 * @example
 * const store = createProgressStore(window.localStorage);
 * store.setDone('typescript/branded-types', true);
 */
export function createProgressStore(storage: Storage | null, key = PROGRESS_STORAGE_KEY): ProgressStore {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null = null;
  let cached: ReadonlySet<string> = EMPTY;

  function read(): string | null {
    try {
      return storage?.getItem(key) ?? null;
    } catch {
      return null; // Storage can throw in private mode or when blocked.
    }
  }

  function getSnapshot(): ReadonlySet<string> {
    const raw = read();
    // WHY the cache: a new Set on every call would make React think the value changed and
    // re-render forever ("The result of getSnapshot should be cached").
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cached = parse(raw);
    }
    return cached;
  }

  function notify() {
    for (const listener of listeners) listener();
  }

  function onStorage(event: StorageEvent) {
    if (event.key === key || event.key === null) notify();
  }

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
    setDone(lessonId, done) {
      const next = new Set(getSnapshot());
      if (done) next.add(lessonId);
      else next.delete(lessonId);
      try {
        storage?.setItem(key, JSON.stringify([...next].sort()));
      } catch {
        // Quota or privacy errors: progress is a convenience, so we keep going.
      }
      notify();
    },
  };
}

function browserStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The app's single progress store. */
export const progressStore = createProgressStore(browserStorage());
