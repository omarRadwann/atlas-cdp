/**
 * WHAT   "Try it" progress: which steps of which Study page are ticked, saved in localStorage.
 * WHY    You tick steps while you click through the app; the ticks must survive navigation and
 *        reloads, so you can see what is left before the interview.
 * TOPIC  External store + `useSyncExternalStore`; validating untrusted storage.
 * HOW    One stored value: `{ [pageId]: stepId[] }`. `useTryProgress(pageId)` returns the ticked
 *        set for one page and a `toggle(stepId)` action.
 * TRADE-OFF  Progress is per device. A real product would save it on the server.
 * SAY IT "Small per-device progress lives in localStorage; React reads it through useSyncExternalStore."
 * SEE    apps/portal/src/study/stored-value.ts
 */
import { useCallback, useMemo } from 'react';
import { createStoredValue, useStoredValue } from './stored-value.ts';

export type ProgressMap = Readonly<Record<string, readonly string[]>>;

export const PROGRESS_STORAGE_KEY = 'atlas.study.progress.v1';

/** Validates saved progress. @example parseProgress({ customers: ['a', 1] }) // { customers: ['a'] } */
export function parseProgress(raw: unknown): ProgressMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const result: Record<string, readonly string[]> = {};
  for (const [pageId, steps] of Object.entries(raw)) {
    if (Array.isArray(steps)) result[pageId] = steps.filter((s): s is string => typeof s === 'string');
  }
  return result;
}

/** The app's one progress store. */
export const progressStore = createStoredValue<ProgressMap>(PROGRESS_STORAGE_KEY, parseProgress, {});

/**
 * Ticked steps of one page, and a toggle.
 * @example const { done, toggle } = useTryProgress('customers'); toggle('filter-gold');
 */
export function useTryProgress(pageId: string) {
  const all = useStoredValue(progressStore);
  const steps = all[pageId];
  // WHY useMemo: a new Set each render would be a new prop value for every checkbox row.
  const done = useMemo(() => new Set(steps ?? []), [steps]);
  const toggle = useCallback(
    (stepId: string) => {
      const current = progressStore.getSnapshot();
      const set = new Set(current[pageId] ?? []);
      if (set.has(stepId)) set.delete(stepId);
      else set.add(stepId);
      progressStore.set({ ...current, [pageId]: [...set] });
    },
    [pageId],
  );
  return { done, toggle };
}
