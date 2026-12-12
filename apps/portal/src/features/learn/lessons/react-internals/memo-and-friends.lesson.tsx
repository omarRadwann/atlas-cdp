/**
 * WHAT   Lesson: `memo`, `useMemo` and `useCallback`: what each one does, and the common
 *        cases where they do nothing at all.
 * WHY    Interviewers love "when does memo NOT help?". The honest answer needs the rule:
 *        memo compares props with Object.is, one prop at a time.
 * TOPIC  React internals: bail-outs, referential equality, memoisation, children as props.
 * HOW    A parent with a text input re-renders on every key press. The child shows a
 *        RenderCounter. Switches turn on memo, a stable object prop (useMemo), a stable callback
 *        (useCallback) and "pass children". Only the right combination stops the child counter.
 * TRADE-OFF  Memoising costs memory and a comparison on every render, and makes code harder to
 *        read. Use it where a profiler shows a slow subtree, or where identity matters (effect
 *        dependencies, context values).
 * SAY IT "memo skips a render only if every prop is Object.is-equal, so inline objects, functions and children break it unless they are memoised."
 * SEE    apps/portal/src/features/learn/components/RenderCounter.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Input, Label } from '@atlas/ui';
import { memo, useCallback, useId, useMemo, useState, type ReactNode } from 'react';
import { Callout, CodeBlock, Compare, LabeledSwitch, RenderCounter } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

interface ChildProps {
  options: { readonly currency: string };
  onSelect: () => void;
  children?: ReactNode;
}

function ChildView({ options, children }: ChildProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border p-3 text-sm">
      <span>
        Child (currency: <code>{options.currency}</code>)
      </span>
      {children}
      <RenderCounter label="Child" />
    </div>
  );
}

// PITFALL: memo(...) must be called ONCE at module level. Calling it inside a component makes a
// new component type every render, so React remounts the child each time.
const MemoChild = memo(ChildView);

function Demo() {
  const [text, setText] = useState('');
  const [useMemoComponent, setUseMemoComponent] = useState(true);
  const [stableObject, setStableObject] = useState(false);
  const [stableCallback, setStableCallback] = useState(false);
  const [passChildren, setPassChildren] = useState(false);
  const inputId = useId();

  const memoOptions = useMemo(() => ({ currency: 'AED' }), []);
  const memoSelect = useCallback(() => undefined, []);
  // Recreated on every render on purpose: these are the "unstable" versions.
  const options = stableObject ? memoOptions : { currency: 'AED' };
  const onSelect = stableCallback ? memoSelect : () => undefined;
  const Child = useMemoComponent ? MemoChild : ChildView;

  return (
    <div className="grid gap-4">
      <div className="grid max-w-sm gap-1.5">
        <Label htmlFor={inputId}>Type here to re-render the parent</Label>
        <Input id={inputId} value={text} onChange={(e) => setText(e.target.value)} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <LabeledSwitch label="Wrap child in memo()" checked={useMemoComponent} onCheckedChange={setUseMemoComponent} />
        <LabeledSwitch
          label="Object prop from useMemo"
          checked={stableObject}
          onCheckedChange={setStableObject}
          hint="Off: options={{ currency: 'AED' }} inline"
        />
        <LabeledSwitch
          label="Callback from useCallback"
          checked={stableCallback}
          onCheckedChange={setStableCallback}
          hint="Off: onSelect={() => ...} inline"
        />
        <LabeledSwitch
          label="Pass JSX children"
          checked={passChildren}
          onCheckedChange={setPassChildren}
          hint="<b>new</b> is a new object every render"
        />
      </div>
      <div className="flex items-center gap-2 text-sm">
        Parent <RenderCounter label="Parent" />
      </div>
      <Child options={options} onSelect={onSelect}>
        {passChildren ? <b>new</b> : undefined}
      </Child>
      <Callout tone="tip">
        Type a letter with different switches. The child stops counting only when memo is on <em>and</em> the object,
        the callback and the children are all stable. One unstable prop is enough to make memo useless, and then it is
        pure overhead.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>When a component renders, React renders all of its children too, by default. Three tools change that:</p>
      <ul>
        <li>
          <code>memo(Component)</code>: before rendering, compare each new prop with the old one using{' '}
          <code>Object.is</code>. If all are equal, skip this component and its subtree (a <em>bail-out</em>).
        </li>
        <li>
          <code>useMemo(fn, deps)</code>: keep the result of <code>fn</code> until a dependency changes. Use it for
          costly calculations and to keep the <em>identity</em> of objects and arrays.
        </li>
        <li>
          <code>useCallback(fn, deps)</code>: the same as <code>useMemo(() =&gt; fn, deps)</code>. It keeps a
          function&apos;s identity; it does not make the function faster.
        </li>
      </ul>
      <h3>When they do nothing</h3>
      <ul>
        <li>An inline object, array or function prop is new every render, so memo always sees a change.</li>
        <li>
          <code>children</code> is a prop. <code>&lt;Memo&gt;&lt;b&gt;x&lt;/b&gt;&lt;/Memo&gt;</code> creates a new
          element object every render.
        </li>
        <li>A memoised child that reads a context still re-renders when that context value changes.</li>
        <li>
          <code>useCallback</code> on a handler passed to a plain DOM element (<code>&lt;button onClick&gt;</code>)
          helps nothing: DOM elements are not memoised.
        </li>
      </ul>
      <Compare
        before={<CodeBlock code={`<Chart options={{ stacked: true }} onHover={(p) => setPoint(p)} />`} />}
        after={
          <CodeBlock
            code={`const options = useMemo(() => ({ stacked: true }), []);
const onHover = useCallback((p: Point) => setPoint(p), []);
<Chart options={options} onHover={onHover} /> // Chart = memo(ChartView)`}
          />
        }
        note="Stable props are what make memo work. Without memo on Chart, the useMemo and useCallback above are wasted."
      />
      <Callout tone="info">
        Often the better fix is structural: move state down into the component that uses it, or pass the expensive part
        as <code>children</code> from a parent that does not re-render. Then nothing needs memoising.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/memo-and-friends',
  track: 'react-internals',
  order: 5,
  title: 'memo, useMemo, useCallback',
  summary:
    'What each memo tool does, why memo compares props one by one with Object.is, and the many cases where it does nothing.',
  sayIt:
    'memo bails out only when every prop is referentially equal, so it needs stable objects and callbacks from useMemo and useCallback; I add it after profiling, and often moving state down is the simpler fix.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/components/CodeBlock.tsx',
      note: 'useMemo keeps the tokenised code while only the "copied" state changes.',
    },
    {
      path: 'apps/portal/src/features/learn/components/RenderCounter.tsx',
      note: 'How the counters in this demo count commits.',
    },
  ],
  questions: [
    {
      q: 'What does React.memo do, and how does it compare props?',
      a: 'memo wraps a component so React can skip rendering it when its props did not change. It compares the old and new props one key at a time with Object.is, which is a shallow, referential comparison. If all props are equal, React reuses the last result and does not render the subtree. You can pass a custom compare function, but it must be fast and correct or you will get stale UI.',
      pocket: 'memo skips a render when every prop is Object.is-equal.',
    },
    {
      q: 'When does useCallback not help?',
      a: 'useCallback only keeps a function identity stable. That matters only if something compares the identity: a memoised child, a dependency array of an effect or of useMemo, or a context value. If the function goes to a plain DOM element or to a component that is not memoised, the child renders anyway and useCallback is just extra work. It also does not make the function run faster.',
      pocket: 'useCallback helps only when someone compares the function identity.',
    },
    {
      q: 'Why can passing children break memo?',
      a: 'children is a normal prop. JSX like <Card><Title /></Card> creates new element objects on every render of the parent. So a memoised Card sees a new children prop each time and renders again. You can memoise the children with useMemo, or restructure so the parent that creates the children does not re-render often.',
      pocket: 'JSX children are new objects every render, so memo sees a change.',
    },
    {
      q: 'How do you decide whether to memoise?',
      a: 'First measure with the React Profiler or the render counters: find components that render often and take real time. Then check whether a structural fix works, such as moving state down or lifting content up as children. If memo is the right tool, memoise the component and make all its props stable. Do not memoise everything by default, because the comparisons and the memory are not free and the code gets harder to read.',
      pocket: 'Profile first, prefer structure, memoise the hot spots with stable props.',
    },
  ],
});
