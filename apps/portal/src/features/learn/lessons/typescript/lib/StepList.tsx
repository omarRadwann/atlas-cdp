/**
 * WHAT   Shows the steps of a type evaluation as a numbered list, with an optional "step through" control.
 * WHY    Conditional and mapped types are hard because the compiler does several steps in your
 *        head. The TypeScript demos model those steps at runtime and show them one by one.
 * TOPIC  Advanced TypeScript: making type evaluation visible.
 * HOW    The caller gives a list of `{ code, note }` steps. A "Next step" button reveals one more
 *        step; "Show all" reveals all. The last visible step is announced with aria-live.
 * TRADE-OFF  The steps are a teaching model written by hand, not output from the real compiler.
 *        Each lesson also has type tests (lib/type-test.ts) that the real compiler checks.
 * SAY IT "Evaluate a conditional type like a function call: substitute, distribute, match, pick a branch."
 * SEE    apps/portal/src/features/learn/lessons/typescript/conditional-types-and-infer.lesson.tsx
 */
import { Button } from '@atlas/ui';
import { useState } from 'react';

export interface Step {
  /** The type expression at this step, e.g. `string extends unknown[] ? ... : never`. */
  readonly code: string;
  /** Plain-English reason for this step. */
  readonly note: string;
}

/**
 * Renders evaluation steps that the reader reveals one at a time.
 * @example <StepList steps={[{ code: 'A | B', note: 'Start' }]} />
 * WHY the parent passes `key={input}`: a new input must restart the walk-through from step 1.
 */
export function StepList({ steps }: { steps: readonly Step[] }) {
  const [visible, setVisible] = useState(1);
  const shown = steps.slice(0, visible);
  const done = visible >= steps.length;
  return (
    <div className="grid gap-2">
      <ol className="grid gap-2" aria-live="polite">
        {shown.map((step, index) => (
          <li key={index} className="grid gap-1 rounded-md border bg-surface p-2">
            <span className="text-xs font-semibold text-muted-foreground">
              Step {index + 1} of {steps.length}
            </span>
            <code className="font-mono text-sm break-all whitespace-pre-wrap" dir="ltr">
              {step.code}
            </code>
            <span className="text-sm text-muted-foreground">{step.note}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={done} onClick={() => setVisible((n) => n + 1)}>
          Next step
        </Button>
        <Button size="sm" variant="outline" disabled={done} onClick={() => setVisible(steps.length)}>
          Show all
        </Button>
        <Button size="sm" variant="ghost" disabled={visible === 1} onClick={() => setVisible(1)}>
          Start again
        </Button>
      </div>
    </div>
  );
}
