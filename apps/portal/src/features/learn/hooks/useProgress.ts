/**
 * WHAT   `useProgress`: the set of finished lessons, and a function to mark one done or not.
 * WHY    Several components (sidebar, home cards, lesson page) show progress. They all read
 *        one external store, so a change in one place updates every other place at once.
 * TOPIC  `useSyncExternalStore` in a custom hook.
 * HOW    `useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)`. The functions are
 *        methods of a module-level store, so they are stable and React does not resubscribe.
 * TRADE-OFF  A module singleton is simple, but tests share it (setup.ts clears localStorage).
 * SAY IT "Custom hooks hide how state is stored; components only see data and actions."
 * SEE    apps/portal/src/features/learn/lib/progress.ts
 */
import { useSyncExternalStore } from 'react';
import { progressStore } from '../lib/progress.ts';

/**
 * Reads lesson progress.
 * @example
 * const { done, setDone } = useProgress();
 * done.has(lesson.id); setDone(lesson.id, true);
 */
export function useProgress() {
  // PITFALL: passing inline arrow functions here would resubscribe on every render.
  const done = useSyncExternalStore(progressStore.subscribe, progressStore.getSnapshot, progressStore.getSnapshot);
  return { done, setDone: progressStore.setDone };
}
