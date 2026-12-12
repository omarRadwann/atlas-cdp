/**
 * WHAT   Lesson: typing a generic React component (`<PickList<T>>`, `<Select<V>>`), render props,
 *        `keyof` props, and refs on generic components.
 * WHY    Tables, selects, lists and comboboxes must work for any item type and still give the
 *        caller the exact type back in callbacks. That is what "generic component" means.
 * TOPIC  Advanced TypeScript in React: generic function components, inference from props,
 *        `<T,>` in .tsx, instantiation expressions, React 19 `ref` as a prop.
 * HOW    The demo renders ONE generic `PickList` with three item types (objects, strings,
 *        numbers). The reader picks an item; `onSelect` receives it with its real type, shown
 *        next to it. Type tests prove the inferred callback types with the real compiler.
 * TRADE-OFF  Generic components cannot be wrapped by `memo` or older `forwardRef` without
 *        losing the type parameter (they return a non-generic type); React 19 ref-as-prop removes
 *        the forwardRef problem, and a typed cast is the usual fix for memo.
 * SAY IT "A generic component infers T from its items prop, so callbacks like onSelect get the exact item type without casts."
 * SEE    packages/ui/src/components/select.tsx, learn/typescript/generics-and-constraints
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Badge, Button, cn } from '@atlas/ui';
import { useState, type ReactNode, type Ref } from 'react';
import { Callout, CodeBlock, RenderCounter } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';
import type { Equal, Expect } from './lib/type-test.ts';

// --- The generic component ----------------------------------------------------------------------------
interface PickListProps<T> {
  items: readonly T[];
  /** A stable key for each item. */
  getKey: (item: T) => string | number;
  /** Render prop: how to draw one item. */
  renderItem: (item: T) => ReactNode;
  onSelect: (item: T) => void;
  selectedKey?: string | number | undefined;
  label: string;
  /** React 19: ref is a normal prop, so the component stays generic. */
  ref?: Ref<HTMLUListElement>;
}

/**
 * A list of buttons over any item type.
 * @example <PickList items={cities} getKey={(c) => c} renderItem={(c) => c} onSelect={(c) => ...} label="Cities" />
 */
function PickList<T>({ items, getKey, renderItem, onSelect, selectedKey, label, ref }: PickListProps<T>) {
  return (
    <ul ref={ref} aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => {
        const key = getKey(item);
        return (
          <li key={key}>
            <Button
              size="sm"
              variant={key === selectedKey ? 'primary' : 'outline'}
              aria-pressed={key === selectedKey}
              onClick={() => onSelect(item)}
            >
              {renderItem(item)}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}

// --- Invented data and type tests ---------------------------------------------------------------------
interface Customer {
  id: string;
  name: string;
  city: string;
}
const CUSTOMERS: readonly Customer[] = [
  { id: 'cus_1', name: 'Lina Haddad', city: 'Dubai' },
  { id: 'cus_2', name: 'Omar Saleh', city: 'Riyadh' },
];
const CITIES = ['Dubai', 'Doha', 'Riyadh', 'Muscat'] as const;
const SCORES = [12, 48, 97] as const;

type PropsOf<T> = Parameters<typeof PickList<T>>[0];
export type TypeChecks = [
  // Instantiation expression: typeof PickList<Customer> is the component with T fixed.
  Expect<Equal<PropsOf<Customer>['onSelect'], (item: Customer) => void>>,
  Expect<Equal<(typeof CITIES)[number], 'Dubai' | 'Doha' | 'Riyadh' | 'Muscat'>>,
];
export function inferenceProof() {
  return (
    <>
      {/* T is inferred as Customer from `items`, so `c.name` is fine. */}
      <PickList
        items={CUSTOMERS}
        getKey={(c) => c.id}
        renderItem={(c) => c.name}
        onSelect={(c) => c.city.toUpperCase()}
        label="ok"
      />
      {/* @ts-expect-error -- T is a city literal union, so a callback that wants a Customer is rejected. */}
      <PickList items={CITIES} getKey={(c) => c} renderItem={(c) => c} onSelect={(c: Customer) => c.name} label="bad" />
    </>
  );
}

// --- Demo --------------------------------------------------------------------------------------------------
type Kind = 'customers' | 'cities' | 'scores';

function Demo() {
  const [kind, setKind] = useState<Kind>('customers');
  const [selected, setSelected] = useState<{ key: string | number; text: string; type: string } | null>(null);

  function choose(next: Kind) {
    setKind(next);
    setSelected(null);
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Switch the item type. The same component draws all three, and onSelect receives each item with its own type.
      </p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Item type">
        {(['customers', 'cities', 'scores'] as const).map((k) => (
          <Button
            key={k}
            size="sm"
            variant={k === kind ? 'secondary' : 'ghost'}
            aria-pressed={k === kind}
            onClick={() => choose(k)}
          >
            {k}
          </Button>
        ))}
      </div>
      <div className={cn('grid gap-2 rounded-md border p-3')}>
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs text-muted-foreground">
            {kind === 'customers'
              ? '<PickList<Customer>>'
              : kind === 'cities'
                ? '<PickList<City>>'
                : '<PickList<Score>>'}{' '}
            (T inferred from items)
          </span>
          <RenderCounter label="PickList parent" />
        </div>
        {kind === 'customers' ? (
          <PickList
            label="Customers"
            items={CUSTOMERS}
            getKey={(c) => c.id}
            renderItem={(c) => `${c.name} (${c.city})`}
            selectedKey={selected?.key}
            // `c` is Customer here: hover it in the editor.
            onSelect={(c) => setSelected({ key: c.id, text: JSON.stringify(c), type: 'Customer' })}
          />
        ) : kind === 'cities' ? (
          <PickList
            label="Cities"
            items={CITIES}
            getKey={(c) => c}
            renderItem={(c) => c}
            selectedKey={selected?.key}
            onSelect={(c) => setSelected({ key: c, text: `"${c}"`, type: "'Dubai' | 'Doha' | 'Riyadh' | 'Muscat'" })}
          />
        ) : (
          <PickList
            label="Scores"
            items={SCORES}
            getKey={(n) => n}
            renderItem={(n) => `${n} pts`}
            selectedKey={selected?.key}
            onSelect={(n) => setSelected({ key: n, text: String(n), type: '12 | 48 | 97' })}
          />
        )}
      </div>
      <p className="text-sm" aria-live="polite">
        {selected ? (
          <>
            onSelect got <code dir="ltr">{selected.text}</code> typed as <Badge tone="primary">{selected.type}</Badge>
          </>
        ) : (
          'Nothing selected yet.'
        )}
      </p>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        A component is a function, so it can be generic like any function. TypeScript infers the type parameter from the
        props, usually from an <code>items</code> or <code>value</code> prop, and then checks every other prop and
        callback against it.
      </p>
      <CodeBlock
        title="PickList<T>"
        highlight={[1, 8]}
        code={`interface PickListProps<T> {
  items: readonly T[];
  getKey: (item: T) => string | number;
  renderItem: (item: T) => ReactNode;
  onSelect: (item: T) => void;
}

function PickList<T>({ items, getKey, renderItem, onSelect }: PickListProps<T>) { ... }

<PickList items={customers} getKey={(c) => c.id} onSelect={(c) => open(c.id)} ... />
//         ^ T = Customer is inferred here, so c is Customer in every callback`}
      />
      <h3>Things that trip people up</h3>
      <ul>
        <li>
          <strong>Arrow functions in .tsx</strong>: <code>const List = &lt;T&gt;(props) =&gt; ...</code> is parsed as a
          JSX tag. Write <code>&lt;T,&gt;</code> or <code>&lt;T extends unknown&gt;</code>, or use a function
          declaration.
        </li>
        <li>
          <strong>Constraints</strong>: Atlas&apos;s <code>Select&lt;V extends string&gt;</code> limits values to
          strings, because Radix stores them as strings; the component maps back to the typed option, so{' '}
          <code>onValueChange</code> gives V, not string.
        </li>
        <li>
          <strong>Refs</strong>: old <code>forwardRef</code> returned a non-generic component and lost T. In React 19,{' '}
          <code>ref</code> is a normal prop, so you add <code>ref?: Ref&lt;HTMLUListElement&gt;</code> to the props and
          the component stays generic.
        </li>
        <li>
          <strong>memo</strong>: <code>memo(PickList)</code> also loses the generic. The common fix is a typed cast:{' '}
          <code>export const MemoPickList = memo(PickList) as typeof PickList;</code>
        </li>
        <li>
          <strong>Explicit type argument</strong>: when inference has nothing to work with (an empty array literal),
          write it: <code>&lt;PickList&lt;Customer&gt; items={'{[]}'} ... /&gt;</code>.
        </li>
      </ul>
      <Callout tone="tip">
        Render props (<code>renderItem</code>) plus a generic make a component <em>headless-friendly</em>: the list owns
        behaviour and keyboard handling, the caller owns how an item looks, and the types connect them.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'typescript/generic-components',
  track: 'typescript',
  order: 10,
  title: 'Typing a generic component',
  summary:
    'Generic React components infer T from props, so render props and callbacks get the exact item type; plus the forwardRef and memo pitfalls.',
  sayIt:
    'I write list-like components as generic functions; T is inferred from the items prop, so onSelect gets the real item type, and in React 19 ref is a plain prop so generics survive.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/ui/src/components/select.tsx',
      note: 'Select<V extends string>: a generic design-system component that returns typed values.',
    },
    {
      path: 'packages/ui/src/components/combobox.tsx',
      note: 'Combobox<V extends string>: the same pattern with search.',
    },
    { path: 'packages/ui/src/data-table/data-table.tsx', note: 'Generic table over TanStack Table row types.' },
  ],
  questions: [
    {
      q: 'How do you type a generic React component?',
      a: 'Write the props as a generic interface, `PickListProps<T>`, and the component as a generic function, `function PickList<T>(props: PickListProps<T>)`. TypeScript infers T from the props at each use, usually from `items` or `value`, so callbacks like `onSelect` and render props receive the exact type. You can constrain T, for example `T extends { id: string }`, when the component needs some field. In a .tsx file an arrow function needs `<T,>` so it is not read as JSX.',
      pocket: 'Generic props interface + generic function; T is inferred from items.',
    },
    {
      q: 'What happens to generics with forwardRef and memo?',
      a: '`forwardRef` and `memo` return a new component type that is not generic, so the type parameter is replaced by unknown and callers lose inference. Before React 19 the usual fix was a cast or a custom typed wrapper. In React 19 `ref` is a normal prop for function components, so you add it to the props type and keep the plain generic function. For `memo`, cast the result back: `memo(List) as typeof List`, with a comment explaining why.',
      pocket: 'They erase T; React 19 ref-as-prop fixes forwardRef, memo needs a typed cast.',
    },
    {
      q: 'Why use render props with a generic list instead of children?',
      a: 'A render prop like `renderItem(item: T)` is called by the list with each item, so the caller can draw it with full type information. `children` is a fixed tree and cannot receive the item. This split lets the list own behaviour (selection, keyboard, virtualization) and the caller own presentation. Headless libraries such as TanStack Table take this idea further with hooks that return typed state and handlers.',
      pocket: 'The list owns behaviour, the caller owns rendering, and T connects them.',
    },
  ],
});
