/**
 * WHAT   Lesson: Headless hooks (and a render-prop comparison), built as a small `useCombobox`.
 * WHY    State, keyboard rules and ARIA are the hard part of a widget. The markup is the easy part
 *        and changes often. A headless hook keeps the hard part once and lets you draw it any way.
 * TOPIC  Headless UI; custom hooks; prop getters; render props; combobox ARIA.
 * HOW    `useCombobox` owns the search text, the active option and the selected options. It returns
 *        "prop getters" (`getInputProps`, `getOptionProps`) that you spread onto your own elements.
 *        The demo draws the SAME hook as a list and as chips. A small render-prop component
 *        shows the older way to share the same logic.
 * TRADE-OFF  The caller must wire the getters correctly. Atlas's own `DataTable` and `Combobox` hide
 *        that wiring for common cases.
 * SAY IT "A headless hook owns behaviour and accessibility, and leaves the markup to the caller."
 * SEE    packages/ui/src/data-table/data-table.tsx, apps/portal/src/features/segments/components/wizard/PreviewList.tsx,
 *        packages/ui/src/components/combobox.tsx, learn/patterns/compound-components
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Label, cn } from '@atlas/ui';
import { useId, useState, type ChangeEvent, type KeyboardEvent, type ReactNode } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat } from '../../components/index.ts';

// ---- The headless hook --------------------------------------------------------------------------

interface Item {
  readonly id: string;
  readonly label: string;
}

interface InputProps {
  readonly role: 'combobox';
  readonly value: string;
  readonly onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  readonly 'aria-expanded': true;
  readonly 'aria-controls': string;
  readonly 'aria-autocomplete': 'list';
  readonly 'aria-activedescendant': string | undefined;
}

interface ListProps {
  readonly id: string;
  readonly role: 'listbox';
  readonly 'aria-multiselectable': true;
}

interface OptionProps {
  readonly id: string;
  readonly role: 'option';
  readonly 'aria-selected': boolean;
  readonly onClick: () => void;
  readonly onMouseEnter: () => void;
}

interface ComboboxState {
  readonly query: string;
  readonly visible: readonly Item[];
  readonly activeIndex: number;
  readonly selectedIds: readonly string[];
  readonly getInputProps: () => InputProps;
  readonly getListProps: () => ListProps;
  readonly getOptionProps: (item: Item, index: number) => OptionProps;
}

/**
 * Behaviour only: no JSX, no styles. Returns state and prop getters.
 * WHY prop getters: the hook can add the right ARIA and handlers, and the caller keeps full control
 * over which element gets them.
 */
function useCombobox(items: readonly Item[]): ComboboxState {
  const baseId = useId();
  const [query, setQuery] = useState('');
  const [rawActive, setRawActive] = useState(0);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);

  const term = query.trim().toLowerCase();
  const visible = items.filter((item) => item.label.toLowerCase().includes(term));
  // WHY clamp while rendering: typing can shrink the list under the saved index. Derive, do not sync.
  const activeIndex = Math.max(0, Math.min(rawActive, visible.length - 1));
  const optionId = (item: Item) => `${baseId}-option-${item.id}`;
  const activeItem = visible[activeIndex];

  const toggle = (id: string) =>
    setSelectedIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  return {
    query,
    visible,
    activeIndex,
    selectedIds,
    getInputProps: () => ({
      role: 'combobox',
      value: query,
      onChange: (event) => {
        setQuery(event.target.value);
        setRawActive(0);
      },
      onKeyDown: (event) => {
        if (event.key === 'ArrowDown' && visible.length > 0) {
          event.preventDefault();
          setRawActive((activeIndex + 1) % visible.length);
        } else if (event.key === 'ArrowUp' && visible.length > 0) {
          event.preventDefault();
          setRawActive((activeIndex - 1 + visible.length) % visible.length);
        } else if (event.key === 'Enter' && activeItem) {
          event.preventDefault();
          toggle(activeItem.id);
        } else if (event.key === 'Escape') {
          setQuery('');
        }
      },
      'aria-expanded': true,
      'aria-controls': `${baseId}-list`,
      'aria-autocomplete': 'list',
      // Focus stays in the input; this attribute tells screen readers which option is "current".
      'aria-activedescendant': activeItem ? optionId(activeItem) : undefined,
    }),
    getListProps: () => ({ id: `${baseId}-list`, role: 'listbox', 'aria-multiselectable': true }),
    getOptionProps: (item, index) => ({
      id: optionId(item),
      role: 'option',
      'aria-selected': selectedIds.includes(item.id),
      onClick: () => toggle(item.id),
      onMouseEnter: () => setRawActive(index),
    }),
  };
}

// ---- Two different looks, one hook --------------------------------------------------------------

const FIELDS: readonly Item[] = [
  { id: 'country', label: 'Country' },
  { id: 'plan', label: 'Plan' },
  { id: 'last-seen', label: 'Last seen' },
  { id: 'email-domain', label: 'Email domain' },
  { id: 'lifetime-value', label: 'Lifetime value' },
  { id: 'churn-risk', label: 'Churn risk' },
];

function ListPicker({ id }: { id: string }) {
  const combo = useCombobox(FIELDS);
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>Pick fields (list look)</Label>
      <input
        id={id}
        className="h-9 rounded-md border bg-background px-3 text-sm"
        placeholder="Type to filter"
        {...combo.getInputProps()}
      />
      <ul {...combo.getListProps()} aria-label="Fields" className="grid gap-1">
        {combo.visible.map((item, index) => {
          const selected = combo.selectedIds.includes(item.id);
          return (
            <li
              key={item.id}
              {...combo.getOptionProps(item, index)}
              className={cn(
                'flex cursor-pointer list-none items-center justify-between rounded-md border px-2 py-1 text-sm',
                index === combo.activeIndex && 'bg-primary-soft',
              )}
            >
              {item.label}
              <span aria-hidden="true">{selected ? 'selected' : ''}</span>
            </li>
          );
        })}
        {combo.visible.length === 0 ? <li className="list-none text-sm text-muted-foreground">No match.</li> : null}
      </ul>
    </div>
  );
}

function ChipPicker({ id }: { id: string }) {
  const combo = useCombobox(FIELDS);
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>Pick fields (chip look)</Label>
      <input
        id={id}
        className="h-9 rounded-md border bg-background px-3 text-sm"
        placeholder="Type to filter"
        {...combo.getInputProps()}
      />
      {/* The same options, drawn as a wrapping row of pills. No hook code changed. */}
      <div {...combo.getListProps()} aria-label="Fields as chips" className="flex flex-wrap gap-2">
        {combo.visible.map((item, index) => {
          const selected = combo.selectedIds.includes(item.id);
          return (
            <span
              key={item.id}
              {...combo.getOptionProps(item, index)}
              className={cn(
                'cursor-pointer rounded-full border px-3 py-0.5 text-xs',
                selected && 'bg-primary text-primary-foreground',
                index === combo.activeIndex && 'ring-2 ring-primary',
              )}
            >
              {item.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * The render-prop version of the same idea: the component calls the hook and hands the state to
 * a function child. Useful when you cannot use a hook, for example in a class component.
 */
function WithCombobox({ children }: { children: (state: ComboboxState) => ReactNode }) {
  return children(useCombobox(FIELDS));
}

function Demo() {
  const listId = useId();
  const chipId = useId();
  const renderPropId = useId();
  return (
    <DemoFrame
      title="One hook, two looks"
      instructions="Click in an input, type, use Arrow keys and Enter. Each look has its own hook instance. The behaviour and ARIA are identical because the code is the same."
    >
      <div className="grid gap-4 md:grid-cols-2">
        <ListPicker id={listId} />
        <ChipPicker id={chipId} />
      </div>

      <div className="grid gap-1">
        <h4 className="text-sm font-semibold">Render-prop version</h4>
        <WithCombobox>
          {(state) => (
            <div className="flex flex-wrap items-center gap-2">
              <Label htmlFor={renderPropId} className="sr-only">
                Filter fields (render-prop look)
              </Label>
              <input
                id={renderPropId}
                className="h-9 rounded-md border bg-background px-3 text-sm"
                placeholder="Type to filter"
                {...state.getInputProps()}
              />
              <Stat label="Visible" value={state.visible.length} />
              <Stat label="Selected" value={state.selectedIds.length} />
              <Badge tone="outline">query: {state.query === '' ? '(empty)' : state.query}</Badge>
            </div>
          )}
        </WithCombobox>
        <p className="text-xs text-muted-foreground">
          The function child gets the same state and getters. It shows counts only, so there is no list to pick from.
          The point is that the logic can be shared this way too.
        </p>
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        A <strong>headless hook</strong> has the logic of a widget but no markup. It returns state and{' '}
        <strong>prop getters</strong>: small functions that give you the props (ARIA, ids, handlers) to spread onto your
        own elements. You choose the HTML and the CSS.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <code>DataTable</code> is built on TanStack Table, a headless library. Its <code>useTable</code> hook owns
          sorting, column visibility and selection; Atlas writes the table markup and the ARIA.
        </li>
        <li>
          Virtual lists use TanStack Virtual&apos;s <code>useVirtualizer</code>. This is the hook that ARCHITECTURE.md
          calls <code>useVirtualList</code>. It owns the scroll maths (which rows are visible, and where) and returns
          numbers. The component draws the rows. See the segment preview list, the live event feed and{' '}
          <code>DataTable</code> with <code>virtual</code>.
        </li>
        <li>
          <code>Combobox</code> is a different style. It composes Popover with cmdk&apos;s unstyled <em>components</em>,
          and it is single-select. cmdk owns filtering and arrow keys. This demo writes the same kind of behaviour by
          hand, as a multi-select hook, so you can see every piece.
        </li>
      </ul>
      <Compare
        beforeNote="A finished widget. The look is fixed inside, so a second design means a copy or more props."
        before={`<FieldPicker
  fields={fields}
  variant="list" // or "chips"? later "tree"?
  chipColor="primary"
  showCount
/>`}
        afterNote="Behaviour in a hook. Each screen draws it as it likes and keeps the same keyboard and ARIA."
        after={`const combo = useCombobox(fields);
<input {...combo.getInputProps()} />
<ul {...combo.getListProps()}>
  {combo.visible.map((f, i) => (
    <li key={f.id} {...combo.getOptionProps(f, i)}>{f.label}</li>
  ))}
</ul>`}
      />
      <CodeBlock
        title="Render prop: the same logic shared by a function child"
        code={`<WithCombobox>
  {(state) => <p>{state.selectedIds.length} selected</p>}
</WithCombobox>`}
      />
      <p>
        <strong>Hooks or render props?</strong> Hooks are shorter and do not add nesting. Render props still help when
        you need a component boundary, for example to scope state to a part of the tree.
      </p>
      <p>
        <strong>Pitfall:</strong> focus stays in the input, so the "current" option is announced with{' '}
        <code>aria-activedescendant</code>. If you forget to spread the getters, the widget looks right but is silent
        for screen readers.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/headless-hooks',
  track: 'patterns',
  title: 'Headless hooks and render props',
  summary: 'Keep state, keyboard and ARIA in a hook with prop getters, and draw the markup any way you like.',
  sayIt: 'A headless hook owns behaviour and accessibility, and leaves the markup to the caller.',
  order: 110,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/ui/src/data-table/data-table.tsx',
      note: 'Headless TanStack Table (and useVirtualizer) with Atlas markup and ARIA.',
    },
    {
      path: 'apps/portal/src/features/segments/components/wizard/PreviewList.tsx',
      note: 'useVirtualizer: a headless hook gives row positions; the component draws the rows.',
    },
    {
      path: 'packages/ui/src/components/combobox.tsx',
      note: 'The real Combobox: single-select, built from Popover and unstyled cmdk parts.',
    },
  ],
  questions: [
    {
      q: 'What is a headless component or hook?',
      a: 'It contains behaviour, state and accessibility, but no markup or styles. You get state and prop getters and render the elements yourself. This lets one piece of logic support many designs. TanStack Table and Downshift are well known examples.',
      pocket: 'Logic and ARIA without markup.',
    },
    {
      q: 'What is a prop getter?',
      a: 'A prop getter is a function that returns the props an element needs, like getInputProps. You spread the result onto your own element. The hook can then add the right ARIA attributes and event handlers, while you keep control of the tag and the class names. It is safer than asking every caller to wire each prop by hand.',
      pocket: 'A function returning ready props to spread on your element.',
    },
    {
      q: 'Hooks or render props: how do you choose?',
      a: 'I start with a hook because it is simple and does not add a wrapper level. A render prop is useful when I need a component boundary, or when I must share logic with a class component. Both share logic without inheritance. Today most new code uses hooks.',
      pocket: 'Hook first; render prop when you need a component boundary.',
    },
    {
      q: 'Why does a combobox use aria-activedescendant?',
      a: 'In a combobox, keyboard focus stays in the text input so the user can keep typing. The highlighted option is not focused, so a screen reader would not know about it. aria-activedescendant points to the id of the current option and tells assistive technology which one it is. Without it, arrow keys would move a highlight that nobody hears.',
      pocket: 'Focus stays in the input; the attribute names the current option.',
    },
  ],
});
