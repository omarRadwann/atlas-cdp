/**
 * WHAT   The "Create segment" wizard as a small finite state machine: steps, allowed moves,
 *        and the submit lifecycle.
 * WHY    Wizards collect bugs from booleans like `isLastStep && !isSubmitting && canGoBack`.
 *        A machine lists every state and every allowed event, so impossible states cannot happen.
 * TOPIC  State machines with `useReducer`; discriminated unions; pure, testable logic.
 * HOW    State = the current step + the furthest step reached + a submit phase.
 *        Events: NEXT (the component sends it only after the step validated), BACK,
 *        GOTO (only to a step already reached), SUBMIT, SUBMIT_OK, SUBMIT_FAIL.
 *        The reducer ignores events that are not allowed in the current state (it returns
 *        the same object), so a double click on "Next" or "Create" cannot skip a step.
 * TRADE-OFF  A hand-written reducer is enough for four steps; XState would add visual
 *        charts and guards but is a heavy dependency for this.
 * SAY IT "Model the wizard as states and events; the reducer is the single place that says what may happen."
 * SEE    apps/portal/src/features/segments/routes/SegmentWizardRoute.tsx,
 *        apps/portal/src/features/segments/__tests__/wizard-machine.test.ts, learn/patterns/state-machine
 */

export const WIZARD_STEPS = ['details', 'rules', 'schedule', 'review'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

export type WizardPhase =
  | { readonly kind: 'editing' }
  | { readonly kind: 'submitting' }
  | { readonly kind: 'failed'; readonly message: string }
  | { readonly kind: 'done'; readonly segmentId: string };

export interface WizardState {
  readonly step: WizardStep;
  /** Index of the furthest step reached; GOTO may jump back to any step up to here. */
  readonly reached: number;
  readonly phase: WizardPhase;
}

export type WizardEvent =
  | { readonly type: 'NEXT' }
  | { readonly type: 'BACK' }
  | { readonly type: 'GOTO'; readonly step: WizardStep }
  | { readonly type: 'SUBMIT' }
  | { readonly type: 'SUBMIT_OK'; readonly segmentId: string }
  | { readonly type: 'SUBMIT_FAIL'; readonly message: string };

/** The starting state. */
export const initialWizardState: WizardState = { step: 'details', reached: 0, phase: { kind: 'editing' } };

/**
 * Index of a step (0-based).
 * @example stepIndex('schedule') // 2
 */
export function stepIndex(step: WizardStep): number {
  return WIZARD_STEPS.indexOf(step);
}

/**
 * The pure transition function.
 * @example
 * const [state, send] = useReducer(wizardReducer, initialWizardState);
 * send({ type: 'NEXT' });
 */
export function wizardReducer(state: WizardState, event: WizardEvent): WizardState {
  const busy = state.phase.kind === 'submitting' || state.phase.kind === 'done';
  const index = stepIndex(state.step);
  switch (event.type) {
    case 'NEXT': {
      const next = WIZARD_STEPS[index + 1];
      if (busy || !next) return state;
      return { ...state, step: next, reached: Math.max(state.reached, index + 1) };
    }
    case 'BACK': {
      const previous = WIZARD_STEPS[index - 1];
      if (busy || !previous) return state;
      return { ...state, step: previous, phase: { kind: 'editing' } };
    }
    case 'GOTO':
      if (busy || stepIndex(event.step) > state.reached) return state;
      return { ...state, step: event.step, phase: { kind: 'editing' } };
    case 'SUBMIT':
      // Only from the review step, and never twice.
      if (busy || state.step !== 'review') return state;
      return { ...state, phase: { kind: 'submitting' } };
    case 'SUBMIT_OK':
      if (state.phase.kind !== 'submitting') return state;
      return { ...state, phase: { kind: 'done', segmentId: event.segmentId } };
    case 'SUBMIT_FAIL':
      if (state.phase.kind !== 'submitting') return state;
      return { ...state, phase: { kind: 'failed', message: event.message } };
  }
}
