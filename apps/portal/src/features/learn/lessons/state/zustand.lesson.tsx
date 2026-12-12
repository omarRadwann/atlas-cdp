/**
 * WHAT   Lesson: Zustand, a small store for feature state that changes often.
 * WHY    The pipeline canvas and the live dashboard update many times per second. Selectors let
 *        each component subscribe to only the slice it needs, so unrelated parts do not re-render.
 * TOPIC  Zustand: `createStore`, `useStore` with selectors, `useShallow`, re-render cost.
 * HOW    The demo store has two fields, `a` and `b`. Two components show one field each, with a
 *        RenderCounter. A mode switch changes how they select: one field, the whole store, or an
 *        object with `useShallow`. You press the buttons and compare the counters.
 * TRADE-OFF  Zustand has no built-in rules or devtools story as strict as Redux, so it is easy
 *        to make a big store with no structure. We keep one small store per feature.
 * SAY IT "In Zustand, the selector is the subscription: select one field and you re-render only for that field."
 * SEE    docs/ARCHITECTURE.md, packages/domain/src/history/history.ts, learn/state/redux-toolkit
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Button } from '@atlas/ui';
import { createStore, useStore, type StoreApi } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, RenderCounter, Toolbar } from '../../components/index.ts';

interface PairState {
  readonly a: number;
  readonly b: number;
  readonly incrementA: () => void;
  readonly incrementB: () => void;
}

/** Makes a fresh store for each demo, so two readers never share state. */
function createPairStore(): StoreApi<PairState> {
  return createStore<PairState>()((set) => ({
    a: 0,
    b: 0,
    incrementA: () => set((s) => ({ a: s.a + 1 })),
    incrementB: () => set((s) => ({ b: s.b + 1 })),
  }));
}

type Mode = 'field' | 'whole' | 'shallow';
type Field = 'a' | 'b';

const MODE_LABEL: Record<Mode, string> = {
  field: 'Select one field',
  whole: 'Select the whole store',
  shallow: 'Select an object with useShallow',
};

/** One component that shows one field. How it selects depends on the mode. */
function FieldCard({ store, field, mode }: { store: StoreApi<PairState>; field: Field; mode: Mode }) {
  // WHY useShallow is always called: hooks must run in the same order on every render.
  // It returns a selector that gives back the SAME object when its fields are equal.
  const pickObject = useShallow((s: PairState) => ({ value: s[field] }));
  const selected = useStore(store, (s) => {
    if (mode === 'whole') return s;
    if (mode === 'shallow') return pickObject(s);
    return s[field];
  });
  const value = typeof selected === 'number' ? selected : 'value' in selected ? selected.value : selected[field];
  return (
    <div className="grid gap-1 rounded-md border bg-background p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <strong>Component {field.toUpperCase()}</strong>
        <RenderCounter label="Renders" />
      </div>
      <span>
        Shows <code>{field}</code>: <output className="font-mono">{value}</output>
      </span>
    </div>
  );
}

function Demo() {
  const [store] = useState(createPairStore);
  const [mode, setMode] = useState<Mode>('field');
  // Buttons call actions straight from the store; they need no subscription and never re-render.
  const { incrementA, incrementB } = store.getState();

  return (
    <DemoFrame
      title="Who re-renders when the store changes?"
      instructions="Press Increment A a few times. In 'Select one field', only Component A re-renders. Switch to 'Select the whole store' and press again: both re-render."
    >
      <Toolbar label="Selection mode">
        {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
          <Button
            key={m}
            size="sm"
            variant={mode === m ? 'primary' : 'outline'}
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
          >
            {MODE_LABEL[m]}
          </Button>
        ))}
      </Toolbar>
      <Toolbar label="Store actions">
        <Button size="sm" variant="secondary" onClick={incrementA}>
          Increment A
        </Button>
        <Button size="sm" variant="secondary" onClick={incrementB}>
          Increment B
        </Button>
      </Toolbar>
      <div className="grid gap-2 md:grid-cols-2">
        <FieldCard store={store} field="a" mode={mode} />
        <FieldCard store={store} field="b" mode={mode} />
      </div>
      <p className="text-xs text-muted-foreground">
        Tip: the counters count commits since the demo mounted. Switching mode re-renders both cards once.
      </p>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>Zustand</strong> is a small store. You create it with a function that returns the state and the actions.
        A component reads it with a hook and a <strong>selector</strong>: a function that picks the part it needs.
        Zustand compares the selected value with the last one. If it is the same, the component does not re-render. So
        the selector is also the subscription.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <strong>Pipelines</strong>: nodes, edges and the undo stack change on every drag. One store per open editor (a
          vanilla store passed by context), and small selectors, so dragging a node does not re-render the side panel.
        </li>
        <li>
          <strong>Segment builder</strong>: each rule row selects only its own node of the rule tree, so typing in one
          rule does not re-render the others.
        </li>
        <li>
          <strong>Live dashboard</strong>: batched socket events update mutable ring buffers in place. The store then
          bumps one <code>version</code> number with a single <code>set</code>, and views select that number.
        </li>
        <li>
          The undo stack comes from <code>createHistory</code> in <code>@atlas/domain</code>; the store only holds the
          current document and calls it.
        </li>
        <li>
          ARCHITECTURE.md section 6 calls this &quot;feature interactive state&quot;: it changes often, so selectors
          matter.
        </li>
      </ul>
      <Compare
        beforeNote="Reading the whole store. The component re-renders on every change, even for fields it does not show."
        before={`function PriceTag() {
  const store = useBoardStore();       // whole store
  return <span>{store.price}</span>;
}`}
        afterNote="Select one field. The component re-renders only when price changes."
        after={`function PriceTag() {
  const price = useBoardStore((s) => s.price);
  return <span>{price}</span>;
}`}
      />
      <CodeBlock
        title="Selecting several fields: wrap the selector in useShallow"
        code={`// Without useShallow, { a, b } is a new object every time, so it always "changes".
const { a, b } = useBoardStore(useShallow((s) => ({ a: s.a, b: s.b })));`}
      />
      <p>
        <strong>PITFALL:</strong> in Zustand 5, a selector that returns a new object or array on every call (without{' '}
        <code>useShallow</code>) can cause an endless render loop. Select primitives, or use <code>useShallow</code>.
      </p>
      <h3>Zustand and Redux</h3>
      <p>
        Redux is stricter: actions, reducers, one global store, devtools. Zustand is lighter: plain functions that call{' '}
        <code>set</code>. We use Redux for slow, global state and Zustand for fast state inside one feature.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'state/zustand',
  track: 'state',
  title: 'Zustand',
  summary:
    'A small store where the selector decides which components re-render. Used for the pipeline canvas and live dashboard.',
  sayIt:
    'In Zustand the selector is the subscription: select one field and the component re-renders only when that field changes.',
  order: 30,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'docs/ARCHITECTURE.md', note: 'Section 6: Zustand is the home of feature interactive state.' },
    { path: 'packages/domain/src/history/history.ts', note: 'The undo engine a Zustand feature store calls.' },
    {
      path: 'apps/portal/src/features/pipelines/store.ts',
      note: 'Canvas nodes, edges and history in one store per editor.',
    },
    {
      path: 'apps/portal/src/features/segments/store.ts',
      note: 'The rule tree store: one store per editor, a selector per row.',
    },
    {
      path: 'apps/portal/src/features/live-dashboard/store.ts',
      note: 'Ring buffers mutated in place, plus a version number views select.',
    },
  ],
  questions: [
    {
      q: 'How does Zustand decide when a component re-renders?',
      a: 'The component passes a selector to the hook. After each change, Zustand runs the selector and compares the result with the previous one using Object.is. If the result is equal, nothing happens. If it is different, the component re-renders. So choosing a small selector means fewer re-renders.',
      pocket: 'Selector result compared with Object.is; same result, no re-render.',
    },
    {
      q: 'What does useShallow do, and when do you need it?',
      a: 'When a selector returns a new object or array, it looks different every time, even if the values are the same. useShallow compares the fields one level deep and returns the old reference if they match. I use it when I select several fields at once. Without it, Zustand 5 can even loop forever on such selectors.',
      pocket: 'useShallow keeps the same reference when the picked fields are equal.',
    },
    {
      q: 'Why use both Redux and Zustand in one app?',
      a: 'They fit different jobs. Redux is good for global state that many parts read and that changes slowly, and the action log helps debugging. Zustand is small and quick for state that is local to one feature and changes many times per second. Each feature keeps its store inside its own folder, so the rule is easy to follow.',
      pocket: 'Redux for global and slow; Zustand for feature-level and fast.',
    },
  ],
});
