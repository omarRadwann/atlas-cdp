/**
 * WHAT   Lesson: Compound components, built from scratch as a tiny Accordion.
 * WHY    "Prop explosion" (`<Card title icon footer showClose ...>`) is a common design smell.
 *        Compound components let the caller arrange the parts, and the parts share state.
 * TOPIC  Compound components; React context; WAI-ARIA disclosure; keyboard navigation.
 * HOW    `Accordion` owns which items are open and shares it through context. `AccordionItem`
 *        adds its own context (value and ids). `AccordionTrigger` and `AccordionPanel` read both.
 *        The demo lets you switch "allow multiple", reorder and remove parts. The real `Tabs` from
 *        `@atlas/ui` is shown below it: same idea, written by Radix.
 * TRADE-OFF  More parts to learn and document than one configurable component, and a part used
 *        outside its parent fails at run time (we throw a clear error).
 * SAY IT "Compound components share state through context, so the caller controls the layout."
 * SEE    packages/ui/src/components/tabs.tsx, packages/ui/src/components/dialog.tsx, packages/ui/src/data-table/data-table.tsx
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Checkbox, Label, Switch, Tabs, TabsContent, TabsList, TabsTrigger, cn } from '@atlas/ui';
import { createContext, use, useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat, Toolbar } from '../../components/index.ts';

// ---- The compound component -------------------------------------------------------------------
// Plain named parts (AccordionItem), not `Accordion.Item`. Static members on a function work, but
// they confuse some lint rules and tree shaking, and named exports read just as well.

interface AccordionState {
  readonly openValues: readonly string[];
  readonly toggle: (value: string) => void;
}

interface ItemState {
  readonly value: string;
  readonly isOpen: boolean;
  readonly triggerId: string;
  readonly panelId: string;
}

const AccordionContext = createContext<AccordionState | null>(null);
const ItemContext = createContext<ItemState | null>(null);

// WHY a throwing hook: a part used outside its parent should fail loudly, not render nothing.
function useAccordion(): AccordionState {
  const state = use(AccordionContext);
  if (!state) throw new Error('Accordion parts must be inside <Accordion>');
  return state;
}
function useItem(): ItemState {
  const state = use(ItemContext);
  if (!state) throw new Error('AccordionTrigger and AccordionPanel must be inside <AccordionItem>');
  return state;
}

function Accordion({ multiple, children, label }: { multiple: boolean; children: ReactNode; label: string }) {
  const [open, setOpen] = useState<readonly string[]>([]);
  // WHY derive: when "multiple" is switched off we show only the first open item, without an effect.
  const openValues = multiple ? open : open.slice(0, 1);

  const toggle = (value: string) => {
    const isOpen = openValues.includes(value);
    if (multiple) setOpen(isOpen ? openValues.filter((v) => v !== value) : [...openValues, value]);
    else setOpen(isOpen ? [] : [value]);
  };

  return (
    <div data-accordion-root="" role="group" aria-label={label} className="grid gap-2">
      <AccordionContext value={{ openValues, toggle }}>{children}</AccordionContext>
      <output className="text-xs text-muted-foreground">
        Open now: {openValues.length === 0 ? 'none' : openValues.join(', ')}
      </output>
    </div>
  );
}

function AccordionItem({ value, children }: { value: string; children: ReactNode }) {
  const { openValues } = useAccordion();
  const baseId = useId();
  const item: ItemState = {
    value,
    isOpen: openValues.includes(value),
    triggerId: `${baseId}-trigger`,
    panelId: `${baseId}-panel`,
  };
  return (
    <ItemContext value={item}>
      <div className="rounded-md border bg-background">{children}</div>
    </ItemContext>
  );
}

function AccordionTrigger({ children }: { children: ReactNode }) {
  const { toggle } = useAccordion();
  const { value, isOpen, triggerId, panelId } = useItem();

  // Keyboard: Up, Down, Home and End move between triggers. Enter and Space work on a real button.
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const root = event.currentTarget.closest('[data-accordion-root]');
    if (!root) return;
    const triggers = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-accordion-trigger]'));
    const index = triggers.indexOf(event.currentTarget);
    let target: number | undefined;
    if (event.key === 'ArrowDown') target = (index + 1) % triggers.length;
    else if (event.key === 'ArrowUp') target = (index - 1 + triggers.length) % triggers.length;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = triggers.length - 1;
    if (target === undefined) return;
    event.preventDefault();
    triggers[target]?.focus();
  };

  return (
    <h4 className="m-0">
      <button
        type="button"
        id={triggerId}
        data-accordion-trigger=""
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => toggle(value)}
        onKeyDown={onKeyDown}
        className="flex w-full items-center justify-between p-2 text-start text-sm font-medium"
      >
        {children}
        <span aria-hidden="true" className={cn('ms-2 transition-transform', isOpen && 'rotate-90')}>
          &gt;
        </span>
      </button>
    </h4>
  );
}

function AccordionPanel({ children }: { children: ReactNode }) {
  const { isOpen, triggerId, panelId } = useItem();
  return (
    // `hidden` removes the panel from the page and from the accessibility tree while closed.
    <div
      id={panelId}
      role="region"
      aria-labelledby={triggerId}
      hidden={!isOpen}
      className="border-t p-2 text-sm text-muted-foreground"
    >
      {children}
    </div>
  );
}

// ---- The demo -----------------------------------------------------------------------------------

interface Section {
  readonly value: string;
  readonly title: string;
  readonly body: string;
}

const SECTIONS: readonly Section[] = [
  { value: 'profile', title: 'Profile', body: 'Name, email and the plan of the customer.' },
  { value: 'events', title: 'Events', body: 'The last events this customer sent to the platform.' },
  { value: 'consent', title: 'Consent', body: 'What the customer agreed to receive, and when.' },
];

function Demo() {
  const [multiple, setMultiple] = useState(false);
  const [reversed, setReversed] = useState(false);
  const [hidden, setHidden] = useState<readonly string[]>([]);
  const multipleId = useId();
  const reversedId = useId();

  const shown = SECTIONS.filter((s) => !hidden.includes(s.value));
  const ordered = reversed ? [...shown].reverse() : shown;

  return (
    <DemoFrame
      title="Build with parts"
      instructions="Switch 'Allow multiple open', reverse the order, or remove a part. The Accordion code never changes; the caller arranges the parts. Try Arrow keys on a header."
    >
      <Toolbar label="Options">
        <div className="flex items-center gap-2">
          <Switch id={multipleId} checked={multiple} onCheckedChange={setMultiple} />
          <Label htmlFor={multipleId}>Allow multiple open</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch id={reversedId} checked={reversed} onCheckedChange={setReversed} />
          <Label htmlFor={reversedId}>Reverse order</Label>
        </div>
        <Stat label="Parts rendered" value={ordered.length} />
      </Toolbar>

      <fieldset className="flex flex-wrap gap-3 border-0 p-0">
        <legend className="mb-1 text-xs text-muted-foreground">Include these items</legend>
        {SECTIONS.map((s) => (
          <div key={s.value} className="flex items-center gap-2">
            <Checkbox
              id={`acc-include-${s.value}`}
              checked={!hidden.includes(s.value)}
              onCheckedChange={(checked) =>
                setHidden((h) => (checked === true ? h.filter((v) => v !== s.value) : [...h, s.value]))
              }
            />
            <Label htmlFor={`acc-include-${s.value}`}>{s.title}</Label>
          </div>
        ))}
      </fieldset>

      <Accordion multiple={multiple} label="Customer details">
        {ordered.map((s) => (
          <AccordionItem key={s.value} value={s.value}>
            <AccordionTrigger>{s.title}</AccordionTrigger>
            <AccordionPanel>{s.body}</AccordionPanel>
          </AccordionItem>
        ))}
      </Accordion>

      <h4 className="text-sm font-semibold">The real Tabs from @atlas/ui</h4>
      <Tabs defaultValue="parts">
        <TabsList aria-label="About compound components">
          <TabsTrigger value="parts">Parts</TabsTrigger>
          <TabsTrigger value="state">Shared state</TabsTrigger>
          <TabsTrigger value="keys">Keyboard</TabsTrigger>
        </TabsList>
        <TabsContent value="parts">Tabs, TabsList, TabsTrigger and TabsContent are separate parts.</TabsContent>
        <TabsContent value="state">Radix keeps the selected value in context. The parts read it.</TabsContent>
        <TabsContent value="keys">Focus a tab and use the arrow keys, just like our Accordion headers.</TabsContent>
      </Tabs>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        <strong>Compound components</strong> are a set of components that work together and share hidden state. The
        parent owns the state. The children read it through context. The caller decides which children to render and in
        which order, so there is no giant list of props.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <code>Tabs</code> (<code>TabsList</code>, <code>TabsTrigger</code>, <code>TabsContent</code>) wraps Radix and
          keeps the value in context.
        </li>
        <li>
          <code>Dialog</code> has a trigger, content, title and description. Every dialog must render a title for screen
          readers.
        </li>
        <li>
          <code>DataTable</code> has a toolbar, a column toggle, a grid and a selection summary. The page puts them
          where it wants.
        </li>
      </ul>
      <Compare
        beforeNote="One component, many props. Every new need adds a prop, and the layout is fixed inside."
        before={`<Accordion
  items={[{ title: 'Profile', body: '...' }]}
  allowMultiple
  iconPosition="end"
  renderTitle={(i) => <b>{i.title}</b>}
  showCount
  footer={<a href="#">More</a>}
/>`}
        afterNote="Small parts. The caller composes them, and the parent shares state."
        after={`<Accordion multiple>
  <AccordionItem value="profile">
    <AccordionTrigger>Profile</AccordionTrigger>
    <AccordionPanel>...</AccordionPanel>
  </AccordionItem>
  <a href="#">More</a>   {/* any extra markup is fine */}
</Accordion>`}
      />
      <CodeBlock
        title="The core of the pattern: a throwing hook reads the parent's state"
        code={`const AccordionContext = createContext<AccordionState | null>(null);

function useAccordion() {
  const state = use(AccordionContext);
  if (!state) throw new Error('Accordion parts must be inside <Accordion>');
  return state;
}`}
      />
      <p>
        <strong>Accessibility:</strong> the trigger is a real button with <code>aria-expanded</code> and{' '}
        <code>aria-controls</code>. The panel has <code>aria-labelledby</code>. Never use a click handler on a plain
        div.
      </p>
      <p>
        <strong>Pitfall:</strong> static members like <code>Accordion.Item</code> look nice, but plain named exports are
        simpler for lint rules and for tree shaking. Atlas uses plain names.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/compound-components',
  track: 'patterns',
  title: 'Compound components',
  summary: 'Small parts that share state through context replace one component with a dozen props.',
  sayIt: 'Compound components share state through context, so the caller controls the layout.',
  order: 100,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    { path: 'packages/ui/src/components/tabs.tsx', note: 'Tabs, TabsList, TabsTrigger and TabsContent over Radix.' },
    { path: 'packages/ui/src/components/dialog.tsx', note: 'Dialog parts, and why every dialog needs a title.' },
    { path: 'packages/ui/src/data-table/data-table.tsx', note: 'DataTable parts that read one table from context.' },
  ],
  questions: [
    {
      q: 'What are compound components and when do you use them?',
      a: 'They are a group of components that share state through context, like Tabs with a list, triggers and panels. The parent holds the state and the children read it. I use them when a component has several parts and the caller needs to control the order or add extra markup. They avoid a long list of props and render props.',
      pocket: 'A parent with shared context and small child parts.',
    },
    {
      q: 'How do the parts talk to each other?',
      a: 'Through React context. The parent provides a value, for example the open items and a toggle function. Each child calls a custom hook that reads the context. The hook throws a clear error if the child is used outside the parent, so mistakes are found early.',
      pocket: 'Context plus a throwing hook.',
    },
    {
      q: 'What are the downsides of compound components?',
      a: 'There are more exports to learn, and the caller can arrange parts in a wrong way. Context also means that every consumer re-renders when the value changes, so I keep the value small. For simple cases a few props are easier. I choose compound parts when the layout needs to be flexible.',
      pocket: 'More API surface; use them when layout must be flexible.',
    },
    {
      q: 'How do you make an accordion accessible?',
      a: 'Each header is a real button inside a heading. The button has aria-expanded and aria-controls that point to the panel. The panel has a region role and aria-labelledby that points back to the button. Enter and Space toggle it, and arrow keys, Home and End move between headers. I use hidden on closed panels so they leave the accessibility tree.',
      pocket: 'Button with aria-expanded and aria-controls, plus arrow keys.',
    },
  ],
});
