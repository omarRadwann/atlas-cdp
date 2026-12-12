/**
 * WHAT   `useCopilot`: runs one co-pilot request at a time and keeps its state in a reducer
 *        state machine (idle -> streaming -> ready | rejected | stopped | failed -> accepted).
 * WHY    A streamed answer has many moving parts: partial text, notes, a Stop button, a final
 *        check, and requests that race each other. A state machine makes impossible states
 *        (e.g. "ready" with no tree) impossible to write.
 * TOPIC  `useReducer` as a state machine with a discriminated union; consuming an async
 *        iterator in an effect-free event handler; cancellation and stale-result protection.
 * HOW    - `ask` aborts any running request, then reads the engine with `for await`, dispatching
 *          one action per chunk. A run id drops chunks from an older run that is still finishing.
 *        - When the stream ends, the reducer runs the guard (a pure function) and moves to
 *          `ready` (with a trusted tree) or `rejected` (with the reason).
 *        - Unmount aborts the running request, so no dispatch happens after unmount.
 * TRADE-OFF  One action per token means one render per token. That is fine for a few hundred
 *        tokens; a long answer would batch tokens per animation frame (see the live dashboard).
 * SAY IT "The co-pilot is a reducer state machine fed by an async iterator, with an AbortController
 *        and a run id so a stale stream can never overwrite a newer one."
 * SEE    apps/portal/src/features/copilot/engine/types.ts, apps/portal/src/features/copilot/engine/guard.ts,
 *        learn/patterns/state-machine
 */
import type { CopilotNote } from '@atlas/domain/copilot';
import type { SegmentGroup } from '@atlas/domain/segments';
import { useCallback, useEffect, useReducer, useRef } from 'react';
import { checkAnswer, type GuardProblem } from '../engine/guard.ts';
import type { AnswerQuality, CopilotEngine } from '../engine/types.ts';

interface Answer {
  readonly sentence: string;
  readonly text: string;
  readonly notes: readonly CopilotNote[];
}

/** Every state the co-pilot can be in. `status` is the discriminant. */
export type CopilotState =
  | { readonly status: 'idle' }
  | ({ readonly status: 'streaming' } & Answer)
  | ({ readonly status: 'ready'; readonly root: SegmentGroup } & Answer)
  | ({ readonly status: 'rejected'; readonly problem: GuardProblem } & Answer)
  | ({ readonly status: 'stopped' } & Answer)
  | ({ readonly status: 'accepted' } & Answer)
  | { readonly status: 'failed'; readonly sentence: string; readonly message: string };

export type CopilotAction =
  | { readonly type: 'start'; readonly sentence: string }
  | { readonly type: 'notes'; readonly notes: readonly CopilotNote[] }
  | { readonly type: 'token'; readonly text: string }
  | { readonly type: 'finish' }
  | { readonly type: 'stop' }
  | { readonly type: 'fail'; readonly message: string }
  | { readonly type: 'accept' }
  | { readonly type: 'reset' };

export const initialCopilotState: CopilotState = { status: 'idle' };

/**
 * The pure state machine. Actions that do not fit the current state are ignored.
 * @example copilotReducer({ status: 'idle' }, { type: 'start', sentence: 'Gold customers' })
 */
export function copilotReducer(state: CopilotState, action: CopilotAction): CopilotState {
  switch (action.type) {
    case 'start':
      return { status: 'streaming', sentence: action.sentence, text: '', notes: [] };
    case 'notes':
      return state.status === 'streaming' ? { ...state, notes: action.notes } : state;
    case 'token':
      return state.status === 'streaming' ? { ...state, text: state.text + action.text } : state;
    case 'finish': {
      if (state.status !== 'streaming') return state;
      // WHY the guard runs here: it is pure, so the reducer stays pure and testable.
      const checked = checkAnswer(state.text);
      const answer = { sentence: state.sentence, text: state.text, notes: state.notes };
      return checked.ok
        ? { status: 'ready', root: checked.value, ...answer }
        : { status: 'rejected', problem: checked.error, ...answer };
    }
    case 'stop':
      return state.status === 'streaming' ? { ...state, status: 'stopped' } : state;
    case 'fail':
      return state.status === 'streaming'
        ? { status: 'failed', sentence: state.sentence, message: action.message }
        : state;
    case 'accept':
      return state.status === 'ready'
        ? { status: 'accepted', sentence: state.sentence, text: state.text, notes: state.notes }
        : state;
    case 'reset':
      return initialCopilotState;
  }
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError';
}

export interface UseCopilotResult {
  readonly state: CopilotState;
  /** Starts a new request (and stops the one running, if any). */
  readonly ask: (sentence: string, quality: AnswerQuality) => Promise<void>;
  readonly stop: () => void;
  readonly accept: () => void;
  readonly reset: () => void;
}

/**
 * Runs co-pilot requests against an engine.
 * @example
 * const { state, ask, stop } = useCopilot(localEngine);
 * <Button onClick={() => void ask(sentence, 'correct')}>Ask</Button>
 */
export function useCopilot(engine: CopilotEngine): UseCopilotResult {
  const [state, dispatch] = useReducer(copilotReducer, initialCopilotState);
  const controllerRef = useRef<AbortController | null>(null);
  const runRef = useRef(0);

  const ask = useCallback(
    async (sentence: string, quality: AnswerQuality) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const run = ++runRef.current;
      // WHY a run id as well as abort: an aborted run may still be between two awaits; the id
      // makes sure nothing it does afterwards touches the newer run's state.
      const current = () => run === runRef.current;
      dispatch({ type: 'start', sentence });
      try {
        for await (const chunk of engine.ask(sentence, { quality, signal: controller.signal })) {
          if (!current()) return;
          dispatch(
            chunk.kind === 'notes' ? { type: 'notes', notes: chunk.notes } : { type: 'token', text: chunk.text },
          );
        }
        if (current()) dispatch({ type: 'finish' });
      } catch (error) {
        if (!current()) return;
        if (isAbortError(error)) dispatch({ type: 'stop' });
        else dispatch({ type: 'fail', message: error instanceof Error ? error.message : String(error) });
      }
    },
    [engine],
  );

  const stop = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  const accept = useCallback(() => {
    dispatch({ type: 'accept' });
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    runRef.current += 1;
    dispatch({ type: 'reset' });
  }, []);

  // Cleanup: leaving the page stops the stream (no dispatch after unmount).
  useEffect(
    () => () => {
      runRef.current += 1;
      controllerRef.current?.abort();
    },
    [],
  );

  return { state, ask, stop, accept, reset };
}
