/**
 * WHAT   Lesson: discriminated unions, narrowing by a tag field, and exhaustiveness with `never`.
 * WHY    They remove "impossible states" (loading AND error AND data at once) and make the
 *        compiler list every place to update when a new case is added. Atlas models ApiError,
 *        Result and the segment rule tree this way.
 * TOPIC  Advanced TypeScript: tagged unions, control-flow narrowing, `switch` + `assertNever`.
 * HOW    The demo has two halves. Left: a "bag of booleans" the reader can set into impossible
 *        combinations. Right: a `RemoteData` union driven by buttons, where only valid
 *        transitions exist, rendered by an exhaustive switch. Errors use the real
 *        `apiErrorMessage` from @atlas/domain.
 * TRADE-OFF  Unions need a switch at each use. For behaviour that varies a lot per case, a
 *        class per case (polymorphism) can be cleaner; unions win for data that crosses the network.
 * SAY IT "Make impossible states impossible: one tag field per case, switch on it, and let assertNever catch the case you forgot."
 * SEE    packages/domain/src/core/api-error.ts, packages/domain/src/core/assert-never.ts
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { apiErrorMessage, assertNever, type ApiError } from '@atlas/domain';
import { Badge, Button, Checkbox, Label } from '@atlas/ui';
import { useId, useState } from 'react';
import { Callout, CodeBlock, Compare } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import type { Equal, Expect } from './lib/type-test.ts';

// --- The union ---------------------------------------------------------------------------------
type RemoteData<T> =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly attempt: number }
  | { readonly status: 'success'; readonly data: T }
  | { readonly status: 'error'; readonly error: ApiError; readonly attempt: number };

type Segment = { readonly name: string; readonly size: number };

/** One place that knows how to show each state; the compiler checks it covers all of them. */
function describe(state: RemoteData<Segment>): string {
  switch (state.status) {
    case 'idle':
      return 'Nothing requested yet.';
    case 'loading':
      return `Loading (attempt ${state.attempt})...`; // `attempt` exists only here and in 'error'
    case 'success':
      return `Loaded "${state.data.name}" with ${state.data.size} customers.`; // `data` is safe: narrowed
    case 'error':
      return apiErrorMessage(state.error);
    default:
      // If someone adds { status: 'stale' } and forgets this switch, `state` is not never here: compile error.
      return assertNever(state);
  }
}

// --- Type tests ----------------------------------------------------------------------------------
type Narrow<S extends RemoteData<Segment>['status']> = Extract<RemoteData<Segment>, { status: S }>;
export type TypeChecks = [
  Expect<Equal<RemoteData<Segment>['status'], 'idle' | 'loading' | 'success' | 'error'>>,
  Expect<Equal<Narrow<'success'>, { readonly status: 'success'; readonly data: Segment }>>,
  Expect<Equal<ApiError['kind'], 'network' | 'http' | 'validation' | 'aborted'>>,
];
export function readData(state: RemoteData<Segment>): unknown {
  // @ts-expect-error -- `data` does not exist until the union is narrowed to 'success'.
  const data: unknown = state.data;
  return data;
}

// --- Transitions: only valid moves exist -----------------------------------------------------------
type Action = { type: 'load' } | { type: 'succeed' } | { type: 'fail'; error: ApiError } | { type: 'reset' };

function reduce(state: RemoteData<Segment>, action: Action): RemoteData<Segment> {
  switch (action.type) {
    case 'load':
      return { status: 'loading', attempt: state.status === 'error' ? state.attempt + 1 : 1 };
    case 'succeed':
      return state.status === 'loading'
        ? { status: 'success', data: { name: 'Weekend buyers in Doha', size: 4210 } }
        : state;
    case 'fail':
      return state.status === 'loading' ? { status: 'error', error: action.error, attempt: state.attempt } : state;
    case 'reset':
      return { status: 'idle' };
    default:
      return assertNever(action);
  }
}

const ERRORS: Record<'network' | 'http' | 'validation', ApiError> = {
  network: { kind: 'network', message: 'The connection was lost' },
  http: { kind: 'http', status: 503, code: 'unavailable', message: 'Service unavailable' },
  validation: {
    kind: 'validation',
    message: 'size must be a number',
    issues: [{ path: 'size', message: 'Expected number' }],
  },
};

function BooleanBag() {
  const [flags, setFlags] = useState({ isLoading: false, hasError: false, hasData: false });
  const baseId = useId();
  const on = Object.values(flags).filter(Boolean).length;
  const impossible = on > 1;
  return (
    <div className="grid gap-2">
      {(Object.keys(flags) as (keyof typeof flags)[]).map((key) => (
        <div key={key} className="flex items-center gap-2">
          <Checkbox
            id={`${baseId}-${key}`}
            checked={flags[key]}
            onCheckedChange={(checked) => setFlags((f) => ({ ...f, [key]: checked === true }))}
          />
          <Label htmlFor={`${baseId}-${key}`} className="font-mono">
            {key}
          </Label>
        </div>
      ))}
      <p className="text-sm" aria-live="polite">
        {impossible ? (
          <Badge tone="danger">Impossible state: what should the screen show?</Badge>
        ) : (
          <Badge tone="neutral">Valid by luck</Badge>
        )}
      </p>
      <p className="text-xs text-muted-foreground">3 booleans = 8 combinations, but only 4 make sense.</p>
    </div>
  );
}

function UnionMachine() {
  const [state, setState] = useState<RemoteData<Segment>>({ status: 'idle' });
  const send = (action: Action) => setState((s) => reduce(s, action));
  const loading = state.status === 'loading';
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={loading} onClick={() => send({ type: 'load' })}>
          load
        </Button>
        <Button size="sm" variant="outline" disabled={!loading} onClick={() => send({ type: 'succeed' })}>
          succeed
        </Button>
        {(Object.keys(ERRORS) as (keyof typeof ERRORS)[]).map((kind) => (
          <Button
            key={kind}
            size="sm"
            variant="outline"
            disabled={!loading}
            onClick={() => send({ type: 'fail', error: ERRORS[kind] })}
          >
            fail: {kind}
          </Button>
        ))}
        <Button size="sm" variant="ghost" onClick={() => send({ type: 'reset' })}>
          reset
        </Button>
      </div>
      <p className="text-sm" aria-live="polite">
        <Badge tone={state.status === 'error' ? 'danger' : state.status === 'success' ? 'success' : 'primary'}>
          {state.status}
        </Badge>{' '}
        {describe(state)}
      </p>
      <CodeBlock title="state" language="json" code={JSON.stringify(state, null, 2)} />
    </div>
  );
}

function Demo() {
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Left: tick two boxes and you have a state nobody planned for. Right: the union only allows real states, and
        buttons that would make a wrong move are disabled.
      </p>
      <Compare
        beforeLabel="Bag of booleans"
        afterLabel="Discriminated union"
        before={<BooleanBag />}
        after={<UnionMachine />}
      />
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        A <strong>discriminated union</strong> (also called a tagged union) is a union of object types that all share
        one field with a <strong>literal</strong> type, the <em>discriminant</em>. Checking that field tells the
        compiler which member you have, so it <strong>narrows</strong> the type and lets you use the fields that only
        that member has.
      </p>
      <CodeBlock
        title="RemoteData<T>"
        highlight={[2, 3, 4, 5]}
        code={`type RemoteData<T> =
  | { status: 'idle' }
  | { status: 'loading'; attempt: number }
  | { status: 'success'; data: T }
  | { status: 'error'; error: ApiError; attempt: number };

if (state.status === 'success') {
  state.data;   // OK: narrowed to the success member
}
state.data;     // error: 'data' does not exist on 'idle' | 'loading' | 'error'`}
      />
      <h3>Exhaustiveness with never</h3>
      <p>
        In a <code>switch</code> on the tag, each <code>case</code> removes one member. After the last case, nothing is
        left, so the value has type <code>never</code>. Passing it to <code>assertNever(value: never)</code> compiles
        only if every case is handled. Add a new status and every switch that forgot it turns red.
      </p>
      <CodeBlock
        title="packages/domain/src/core/assert-never.ts"
        code={`export function assertNever(value: never, message = 'Unexpected value'): never {
  throw new Error(\`\${message}: \${JSON.stringify(value)}\`);
}

switch (error.kind) {
  case 'network': ...
  case 'http': ...          // error.status is available here
  case 'validation': ...    // error.issues is available here
  case 'aborted': ...
  default: return assertNever(error); // compile error if a kind is missing
}`}
      />
      <Callout tone="tip">
        The runtime throw is a safety net for data that breaks the types (for example a new kind from a newer server).
        The compile-time check is the real value.
      </Callout>
      <h3>Rules that make narrowing work</h3>
      <ul>
        <li>
          The tag must be a literal type (string, number or boolean literal), not plain <code>string</code>.
        </li>
        <li>
          Destructuring loses the link in older code: <code>const {'{ status, data }'} = state</code>. TypeScript now
          narrows destructured fields from a <code>const</code> union too, but keeping the object is clearer.
        </li>
        <li>
          Narrowing does not survive a callback that runs later, if the variable can be reassigned. (Since TypeScript
          5.4 it does survive when the callback is created after the last assignment.) Copying to a{' '}
          <code>const</code> first always works.
        </li>
      </ul>
      <Callout tone="info">
        Reducer actions (<code>{'{ type: "load" } | { type: "fail"; error }'}</code>) are discriminated unions too.
        Redux Toolkit generates them; the demo&apos;s <code>reduce</code> function is a hand-written one with{' '}
        <code>assertNever</code> on the action.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/discriminated-unions',
  track: 'typescript',
  order: 5,
  title: 'Discriminated unions and exhaustiveness',
  summary:
    'One literal tag per case removes impossible states; switching on it narrows the type, and assertNever catches forgotten cases.',
  sayIt:
    'I model states as a discriminated union with a literal tag, switch on the tag to narrow, and end with assertNever so adding a case breaks every switch that forgot it.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/core/api-error.ts',
      note: 'ApiError union (network | http | validation | aborted) and an exhaustive switch in apiErrorMessage.',
    },
    { path: 'packages/domain/src/core/assert-never.ts', note: 'assertNever(value: never): the exhaustiveness check.' },
    {
      path: 'packages/domain/src/core/result.ts',
      note: 'Result<T, E> = Ok<T> | Err<E>, discriminated by the boolean field ok.',
    },
  ],
  questions: [
    {
      q: 'What is a discriminated union and why use one for UI state?',
      a: 'It is a union of object types that share a field with a different literal type in each member, such as `status: "loading" | "success" | "error"`. Checking that field narrows the value to one member, so fields like `data` or `error` are only available when they exist. Compared with separate booleans, it removes impossible combinations such as loading and error at the same time. It also documents all states in one type and makes transitions explicit.',
      pocket: 'One tagged type per state, so impossible combinations cannot be written.',
    },
    {
      q: 'How do you make sure every case of a union is handled?',
      a: 'Switch on the discriminant and, in the default branch, pass the value to a function that takes `never`, like `assertNever(value)`. After all cases are handled the value is narrowed to never, so the call compiles. If a new member is added and a case is missing, the value is that member, not never, and the compiler reports an error at that line. The function also throws at runtime as a guard against unexpected data. Some teams use the `switch-exhaustiveness-check` lint rule as well.',
      pocket: 'Default branch calls assertNever(value: never); a missing case becomes a compile error.',
    },
    {
      q: 'When does narrowing get lost?',
      a: 'Narrowing is based on control flow, so it is lost when TypeScript cannot be sure the value did not change. A common case is a `let` variable or an object property used inside a callback that runs later, because it might be reassigned in between. Narrowing also does not pass through a function call that returns the field unless the function is a type guard. Copying the narrowed value to a `const` before the callback fixes most cases.',
      pocket: 'Mutable variables used in later callbacks lose narrowing; copy to a const.',
    },
    {
      q: 'Discriminated union or class hierarchy?',
      a: 'Unions are plain data: they serialize to JSON, work across the network and in Redux, and every function that handles them is checked for missing cases. Classes put behaviour next to data and let you add a new case without touching a central switch. In React and TypeScript code, most state and messages are data, so unions fit better. If each case has a lot of different behaviour and new cases are added often by plugins, polymorphism or a registry can be cleaner.',
      pocket: 'Unions for data and exhaustive checks; classes or registries for open-ended behaviour.',
    },
  ],
});
