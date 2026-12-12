/**
 * WHAT   Small helpers shared by the React internals demos: an artificial slow-down, a log
 *        store that is safe to write during render, and a log viewer.
 * WHY    Internals are invisible. Demos must slow React down on purpose and record what it did,
 *        without the recording itself causing extra renders.
 * TOPIC  External stores (`useSyncExternalStore`); render-phase purity.
 * HOW    `createLog()` returns a store. `push` only records (safe during render, no notify);
 *        `flush` publishes to subscribers (call it from an effect or an event handler).
 *        `LogView` subscribes and shows the newest lines.
 * TRADE-OFF  A busy-wait (`slowDown`) freezes the main thread like real heavy work would. It is
 *        a teaching tool; real code never blocks on purpose.
 * SAY IT "Record in render, publish after commit: never set state while React is rendering."
 * SEE    apps/portal/src/features/learn/lessons/react-internals/render-vs-commit.lesson.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a demo kit exports helpers next to components; fast refresh is not needed. */
import { Button } from '@atlas/ui';
import { useSyncExternalStore } from 'react';

/**
 * Blocks the main thread for `ms` milliseconds (simulates an expensive component).
 * @example function SlowRow() { slowDown(2); return <li>row</li>; }
 */
export function slowDown(ms: number): void {
  const end = performance.now() + ms;
  while (performance.now() < end) {
    // Busy-wait on purpose: this is the "expensive render" in the demos.
  }
}

export interface LogStore {
  /** Record a line. Safe during render: it does not notify. */
  push: (line: string) => void;
  /** Publish recorded lines to subscribers. Call after commit or in an event handler. */
  flush: () => void;
  clear: () => void;
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => readonly string[];
}

/**
 * Creates a log store that keeps the newest `max` lines.
 * @example
 * const log = createLog();
 * log.push('render'); useEffect(() => log.flush());
 */
export function createLog(max = 14): LogStore {
  let lines: string[] = [];
  let snapshot: readonly string[] = [];
  let sequence = 0;
  const listeners = new Set<() => void>();
  const store: LogStore = {
    push: (line) => {
      sequence += 1;
      lines.push(`${String(sequence).padStart(3, '0')}  ${line}`);
      if (lines.length > max) lines = lines.slice(-max);
    },
    flush: () => {
      // A new array only when something changed, so getSnapshot stays stable otherwise.
      if (snapshot.length === lines.length && snapshot.every((line, i) => line === lines[i])) return;
      snapshot = [...lines];
      for (const listener of listeners) listener();
    },
    clear: () => {
      lines = [];
      store.flush();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
  };
  return store;
}

/**
 * Shows the newest lines of a log store.
 * @example <LogView log={log} title="What React did" />
 */
export function LogView({ log, title }: { log: LogStore; title: string }) {
  const lines = useSyncExternalStore(log.subscribe, log.getSnapshot, log.getSnapshot);
  return (
    <section className="grid gap-1" aria-label={title}>
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{title}</h3>
        <Button variant="ghost" size="sm" onClick={log.clear}>
          Clear log
        </Button>
      </div>
      <pre
        className="min-h-24 overflow-auto rounded-md border bg-muted p-2 font-mono text-xs leading-5"
        tabIndex={0}
        role="region"
        aria-label={`${title} (lines)`}
      >
        {lines.length === 0 ? 'Nothing yet. Use the controls above.' : lines.join('\n')}
      </pre>
    </section>
  );
}

/**
 * A small label + number pair for demo read-outs.
 * @example <Stat label="Commits" value={3} />
 */
export function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="grid rounded-md border px-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-mono text-lg font-semibold tabular-nums">{value}</span>
    </div>
  );
}
