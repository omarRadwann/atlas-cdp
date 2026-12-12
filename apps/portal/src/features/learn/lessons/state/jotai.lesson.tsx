/**
 * WHAT   Lesson: Jotai, state built from small atoms that can depend on each other.
 * WHY    Some state is a web of small values (price, quantity, total). Atoms let each component
 *        subscribe to exactly one value, and derived values update by themselves.
 * TOPIC  Jotai: primitive atoms, derived (read-only) atoms, write-only action atoms, `Provider`, `createStore`.
 * HOW    The demo has price and quantity atoms, a derived total atom and a write-only action atom.
 *        Each component reads one atom and shows a RenderCounter. Change price and only the
 *        components that use price (or the total) re-render.
 * TRADE-OFF  Atoms are spread across files, so there is no single place that shows all state.
 *        A top-down store like Zustand is easier to read as a whole.
 * SAY IT "Jotai is bottom-up: many small atoms, and a component re-renders only for the atoms it reads."
 * SEE    docs/ARCHITECTURE.md, learn/state/zustand, learn/state/derived-state
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Button, Input, Label } from '@atlas/ui';
import { Provider, atom, createStore, useAtom, useAtomValue, useSetAtom } from 'jotai';
import { useState, type ReactNode } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, RenderCounter, Toolbar } from '../../components/index.ts';

// Atoms are only descriptions. They hold no value. The value lives in a store.
const priceAtom = atom(20);
const quantityAtom = atom(2);

// A derived atom: no setter, no state of its own. It recomputes when price or quantity change.
const totalAtom = atom((get) => get(priceAtom) * get(quantityAtom));

// A write-only atom: the first argument is null because there is nothing to read.
// WHY: a component that only triggers it can use `useSetAtom` and never re-render on changes.
const addQuantityAtom = atom(null, (get, set, amount: number) => {
  set(quantityAtom, Math.max(0, get(quantityAtom) + amount));
});
const resetAtom = atom(null, (_get, set) => {
  set(priceAtom, 20);
  set(quantityAtom, 2);
});

function toNumber(raw: string): number {
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-2 rounded-md border bg-background p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <strong>{title}</strong>
        <RenderCounter label="Renders" />
      </div>
      {children}
    </div>
  );
}

function PriceField() {
  const [price, setPrice] = useAtom(priceAtom);
  return (
    <Card title="PriceField (reads price)">
      <Label htmlFor="jotai-price">Price</Label>
      <Input
        id="jotai-price"
        type="number"
        min={0}
        value={price}
        onChange={(e) => setPrice(toNumber(e.target.value))}
      />
    </Card>
  );
}

function QuantityField() {
  const [quantity, setQuantity] = useAtom(quantityAtom);
  return (
    <Card title="QuantityField (reads quantity)">
      <Label htmlFor="jotai-quantity">Quantity</Label>
      <Input
        id="jotai-quantity"
        type="number"
        min={0}
        value={quantity}
        onChange={(e) => setQuantity(toNumber(e.target.value))}
      />
    </Card>
  );
}

function TotalView() {
  const total = useAtomValue(totalAtom);
  return (
    <Card title="TotalView (reads total)">
      <output aria-live="polite" className="font-mono text-lg">
        Total: {total}
      </output>
    </Card>
  );
}

function Actions() {
  // Only setters here. This component subscribes to nothing, so it renders once.
  const addQuantity = useSetAtom(addQuantityAtom);
  const reset = useSetAtom(resetAtom);
  return (
    <Card title="Actions (write only)">
      <Toolbar label="Actions">
        <Button size="sm" variant="secondary" onClick={() => addQuantity(1)}>
          Add 1
        </Button>
        <Button size="sm" variant="secondary" onClick={() => addQuantity(-1)}>
          Remove 1
        </Button>
        <Button size="sm" variant="ghost" onClick={reset}>
          Reset
        </Button>
      </Toolbar>
    </Card>
  );
}

function Demo() {
  // WHY own store: atoms are descriptions. Each Provider with its own store gets its own values,
  // so this demo never shares state with another page.
  const [store] = useState(createStore);
  return (
    <DemoFrame
      title="Four components, three atoms"
      instructions="Type a new price: PriceField and TotalView re-render, QuantityField does not. Press Add 1: QuantityField and TotalView re-render, PriceField does not, and Actions never does."
    >
      <Provider store={store}>
        <div className="grid gap-2 md:grid-cols-2">
          <PriceField />
          <QuantityField />
          <TotalView />
          <Actions />
        </div>
      </Provider>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>Jotai</strong> builds state from <strong>atoms</strong>. An atom is a small description of one piece of
        state. A component calls <code>useAtom</code> (read and write), <code>useAtomValue</code> (read) or{' '}
        <code>useSetAtom</code> (write) and subscribes to only that atom.
      </p>
      <h3>Three kinds of atom</h3>
      <ul>
        <li>
          <strong>Primitive</strong>: <code>atom(20)</code>. Holds a value.
        </li>
        <li>
          <strong>Derived</strong>: <code>atom((get) =&gt; get(a) * get(b))</code>. No stored value. It follows its
          inputs, so you never write sync code.
        </li>
        <li>
          <strong>Write-only</strong>: <code>atom(null, (get, set, arg) =&gt; ...)</code>. An action that can update
          several atoms in one step.
        </li>
      </ul>
      <h3>Jotai and Zustand</h3>
      <p>
        Zustand is <strong>top-down</strong>: one store object, and selectors pick pieces from it. Jotai is{' '}
        <strong>bottom-up</strong>: many atoms, and the dependency graph is built by <code>get</code> calls. Atoms fit a
        form-like web of connected values. A store fits one big document with actions, like the pipeline canvas. Atlas
        uses Zustand for features and Redux for global state, so this lesson is for comparison and interviews.
      </p>
      <Compare
        beforeNote="The total is stored next to its inputs. Every place that changes price or quantity must remember to update it too."
        before={`const [price, setPrice] = useState(20);
const [qty, setQty] = useState(2);
const [total, setTotal] = useState(40);  // can go out of sync
const onPrice = (p: number) => { setPrice(p); setTotal(p * qty); };`}
        afterNote="The total is derived. It cannot be wrong, and only components that read it re-render."
        after={`const priceAtom = atom(20);
const qtyAtom = atom(2);
const totalAtom = atom((get) => get(priceAtom) * get(qtyAtom));

const total = useAtomValue(totalAtom);`}
      />
      <CodeBlock
        title="Own store and Provider"
        code={`// Without a Provider, atoms use a shared default store.
// A Provider with createStore() gives an isolated copy, which is good for tests and demos.
const store = createStore();
<Provider store={store}>...</Provider>`}
      />
      <p>
        <strong>PITFALL:</strong> do not create an atom inside a component body; it would be a new atom on every render.
        Create atoms at module scope, or memoize them.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'state/jotai',
  track: 'state',
  title: 'Jotai',
  summary:
    'Atoms, derived atoms and write-only action atoms: bottom-up state, compared with the top-down Zustand store.',
  sayIt:
    'Jotai is bottom-up: many small atoms, derived values follow automatically, and a component re-renders only for atoms it reads.',
  order: 40,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'docs/ARCHITECTURE.md', note: 'Section 6: which kind of state lives where (Jotai is a comparison here).' },
    {
      path: 'apps/portal/src/features/learn/lessons/state/zustand.lesson.tsx',
      note: 'The top-down counterpart: the same re-render idea with a store.',
    },
    {
      path: 'apps/portal/src/features/pipelines/store.ts',
      note: 'The pipeline editor store: the top-down Zustand choice for the canvas.',
    },
  ],
  questions: [
    {
      q: 'What is an atom in Jotai?',
      a: 'An atom is a small description of one piece of state. It does not hold the value itself; the value lives in a store. A component that uses the atom subscribes to it. I can make atoms that derive from other atoms with a read function, so the values stay in sync by design.',
      pocket: 'An atom is a tiny unit of state; the store holds its value.',
    },
    {
      q: 'Jotai or Zustand: how do you choose?',
      a: 'Zustand is top-down: I have one store with actions, and selectors pick parts. It is good for one big document, like a canvas with nodes and edges. Jotai is bottom-up: many small atoms that depend on each other. It is good for a web of small connected values. Both avoid extra re-renders, so I pick the shape that fits the data.',
      pocket: 'Zustand for one document with actions; Jotai for many connected small values.',
    },
    {
      q: 'What is a derived atom and why is it useful?',
      a: 'A derived atom has a read function that calls get on other atoms. It has no state of its own, so it cannot go out of sync. When an input atom changes, Jotai recomputes it and only components that read it re-render. It is the atom version of "never store what you can compute".',
      pocket: 'A derived atom is computed from other atoms and cannot go stale.',
    },
    {
      q: 'Why does a component using useSetAtom never re-render?',
      a: 'useSetAtom returns only the setter and does not subscribe to the value. The setter function is stable. So the component has no reason to re-render when the atom changes. This is good for buttons that only trigger actions.',
      pocket: 'useSetAtom gives a stable setter and no subscription.',
    },
  ],
});
