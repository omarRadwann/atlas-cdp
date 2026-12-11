/**
 * WHAT   A generic undo/redo engine built on the Command pattern.
 * WHY    The pipeline canvas and the segment builder both need undo/redo. One tested engine
 *        serves both, and it does not care what the state looks like.
 * TOPIC  Command pattern; Composite pattern (merged commands); immutable updates.
 * HOW    A `Command<S>` knows how to `apply` itself to a state and how to `revert` it.
 *        `execute` applies a command and pushes it on the undo stack; a new command clears
 *        the redo stack. `undo` pops from past to future; `redo` does the opposite.
 *        Coalescing: commands with the same `coalesceKey` that arrive close together merge into
 *        one step (dragging a node creates 60 moves but should undo as one).
 *        `maxDepth` drops the oldest steps so memory stays bounded.
 * TRADE-OFF  Commands store how to undo (small). The alternative is snapshots of the whole
 *        state per step: simpler, but heavy for large canvases.
 * SAY IT "Each change is an object that can apply and revert itself, so undo is just walking a stack."
 * SEE    learn/patterns/command, apps/portal/src/features/pipelines
 */

/** One reversible change to a state of type S. */
export interface Command<S> {
  /** Human label, e.g. "Move node" (shown in an undo menu). */
  readonly label: string;
  apply(state: S): S;
  revert(state: S): S;
  /** Commands with the same key that arrive within the coalesce window merge into one step. */
  readonly coalesceKey?: string;
}

export interface HistoryOptions {
  /** Most steps kept on the undo stack. Default 100. */
  readonly maxDepth?: number;
  /** Time window in ms for merging commands with the same coalesceKey. Default 500. */
  readonly coalesceWindowMs?: number;
  /** Clock, injected so tests control time. Default `Date.now`. */
  readonly now?: () => number;
}

export interface History<S> {
  execute(state: S, command: Command<S>): S;
  undo(state: S): S;
  redo(state: S): S;
  canUndo(): boolean;
  canRedo(): boolean;
  /** Labels of the undo stack, newest last. */
  undoLabels(): readonly string[];
  clear(): void;
  /** Stops the next command from merging with the previous one (e.g. on pointer up). */
  breakCoalescing(): void;
}

interface Entry<S> {
  readonly command: Command<S>;
  readonly at: number;
}

/**
 * Joins two commands into one (Composite pattern): apply runs a then b; revert runs b then a.
 * @example
 * const both = combineCommands(moveA, moveB);
 */
export function combineCommands<S>(first: Command<S>, second: Command<S>): Command<S> {
  return {
    label: second.label,
    ...(second.coalesceKey === undefined ? {} : { coalesceKey: second.coalesceKey }),
    apply: (state) => second.apply(first.apply(state)),
    // WHY reverse order: undo must unwind the most recent change first.
    revert: (state) => first.revert(second.revert(state)),
  };
}

/**
 * Creates an undo/redo history for states of type S.
 * @example
 * const history = createHistory<number>();
 * let n = history.execute(0, { label: 'add 1', apply: (s) => s + 1, revert: (s) => s - 1 });
 * n = history.undo(n); // 0
 */
export function createHistory<S>(options: HistoryOptions = {}): History<S> {
  const maxDepth = options.maxDepth ?? 100;
  const windowMs = options.coalesceWindowMs ?? 500;
  const now = options.now ?? (() => Date.now());

  let past: Entry<S>[] = [];
  let future: Entry<S>[] = [];
  let coalescingBroken = false;

  return {
    execute(state, command) {
      const next = command.apply(state);
      const time = now();
      const top = past.at(-1);
      const canMerge =
        !coalescingBroken &&
        top !== undefined &&
        command.coalesceKey !== undefined &&
        top.command.coalesceKey === command.coalesceKey &&
        time - top.at <= windowMs;

      if (canMerge) {
        past = [...past.slice(0, -1), { command: combineCommands(top.command, command), at: time }];
      } else {
        past = [...past, { command, at: time }];
        // PITFALL: forgetting the limit makes a long session grow memory forever.
        if (past.length > maxDepth) past = past.slice(past.length - maxDepth);
      }
      coalescingBroken = false;
      // A new change makes the old "redo" branch meaningless.
      future = [];
      return next;
    },
    undo(state) {
      const top = past.at(-1);
      if (!top) return state;
      past = past.slice(0, -1);
      future = [...future, top];
      coalescingBroken = true;
      return top.command.revert(state);
    },
    redo(state) {
      const top = future.at(-1);
      if (!top) return state;
      future = future.slice(0, -1);
      past = [...past, top];
      coalescingBroken = true;
      return top.command.apply(state);
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    undoLabels: () => past.map((entry) => entry.command.label),
    clear() {
      past = [];
      future = [];
    },
    breakCoalescing() {
      coalescingBroken = true;
    },
  };
}
