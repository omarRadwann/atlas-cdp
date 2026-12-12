/**
 * WHAT   Unit tests for the wizard's step machine.
 * WHY    A reducer is a pure function: given a state and an event, check the next state.
 *        Impossible moves (skip ahead, submit twice) must be ignored, not half-applied.
 * TOPIC  Finite state machines with `useReducer`; testing pure functions.
 * HOW    Feed a list of events through the reducer and compare the final state.
 * TRADE-OFF  No UI here; the integration test drives the real wizard once.
 * SAY IT "Model the steps as a state machine and illegal transitions simply cannot happen."
 * SEE    apps/portal/src/features/segments/wizard-machine.ts
 */
import { describe, expect, it } from 'vitest';
import { initialWizardState, stepIndex, wizardReducer, type WizardEvent, type WizardState } from '../wizard-machine.ts';

const run = (events: readonly WizardEvent[], from: WizardState = initialWizardState) =>
  events.reduce(wizardReducer, from);

describe('wizard machine', () => {
  it('walks forward and remembers the furthest step', () => {
    const state = run([{ type: 'NEXT' }, { type: 'NEXT' }, { type: 'BACK' }]);
    expect(state.step).toBe('rules');
    expect(state.reached).toBe(stepIndex('schedule'));
  });

  it('cannot jump past the furthest step reached', () => {
    const state = run([{ type: 'NEXT' }, { type: 'GOTO', step: 'review' }]);
    expect(state.step).toBe('rules');
    expect(run([{ type: 'NEXT' }, { type: 'NEXT' }, { type: 'GOTO', step: 'details' }]).step).toBe('details');
  });

  it('submits only from review, once, and ends in done', () => {
    expect(run([{ type: 'SUBMIT' }])).toBe(initialWizardState);
    const review = run([{ type: 'NEXT' }, { type: 'NEXT' }, { type: 'NEXT' }]);
    expect(review.step).toBe('review');
    const submitting = wizardReducer(review, { type: 'SUBMIT' });
    expect(submitting.phase.kind).toBe('submitting');
    // A second click while busy, or BACK, changes nothing.
    expect(wizardReducer(submitting, { type: 'SUBMIT' })).toBe(submitting);
    expect(wizardReducer(submitting, { type: 'BACK' })).toBe(submitting);
    const done = wizardReducer(submitting, { type: 'SUBMIT_OK', segmentId: 'seg_9' });
    expect(done.phase).toEqual({ kind: 'done', segmentId: 'seg_9' });
  });

  it('keeps the error after a failed submit and allows a retry', () => {
    const review = run([{ type: 'NEXT' }, { type: 'NEXT' }, { type: 'NEXT' }, { type: 'SUBMIT' }]);
    const failed = wizardReducer(review, { type: 'SUBMIT_FAIL', message: 'server' });
    expect(failed.phase).toEqual({ kind: 'failed', message: 'server' });
    expect(wizardReducer(failed, { type: 'SUBMIT' }).phase.kind).toBe('submitting');
    // A late answer for a submit that is no longer running is ignored.
    expect(wizardReducer(failed, { type: 'SUBMIT_OK', segmentId: 'x' })).toBe(failed);
  });
});
