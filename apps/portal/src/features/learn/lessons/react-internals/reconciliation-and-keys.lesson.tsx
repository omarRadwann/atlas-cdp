/**
 * WHAT   Lesson: how React decides to keep, update or replace a component (reconciliation), and
 *        why list keys must be stable ids.
 * WHY    Wrong keys cause the most confusing bugs: text typed in one row jumps to another row,
 *        or state resets for no visible reason.
 * TOPIC  React internals: reconciliation heuristics (type + key at the same position), keys,
 *        resetting state with a key.
 * HOW    The demo is a list of rows. Each row has its own input (local DOM state) and a mount
 *        tag (state set once, when the row mounts). Switch between index keys and id keys, then
 *        add at the top, shuffle or remove, and see which state follows which customer.
 * TRADE-OFF  Index keys are fine for static lists that never reorder; ids cost nothing when the
 *        data has them, so we use ids everywhere in Atlas.
 * SAY IT "React matches children by type and key; a stable key keeps state with the item, an index key keeps it with the position."
 * SEE    apps/portal/src/features/learn/pages/LessonPage.tsx (key={lesson.id} resets a lesson)
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object; fast refresh is not needed here. */
import { Button, Input, RadioGroup, RadioGroupItem, Label } from '@atlas/ui';
import { useId, useState } from 'react';
import { Callout, CodeBlock, Compare } from '../../components/index.ts';
import { defineLesson } from '../../types.ts';

interface Customer {
  readonly id: string;
  readonly name: string;
}

const NAMES = ['Amal', 'Faris', 'Huda', 'Karim', 'Lina', 'Nabil', 'Rana', 'Tariq', 'Yara', 'Zaid'];
let nextNumber = 4;
/** Gives each mounted row a visible tag, so a remount is easy to spot. Module scope on purpose. */
let mountCounter = 0;
function createMountTag(): string {
  mountCounter += 1;
  return `#${mountCounter}`;
}

function Row({ customer }: { customer: Customer }) {
  // Runs once per MOUNT (lazy initial state). A new tag means React created a new instance.
  const [tag] = useState(createMountTag);
  const inputId = useId();
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-md border p-2">
      <span className="w-14 font-mono text-xs text-muted-foreground">mount {tag}</span>
      <Label htmlFor={inputId} className="w-16">
        {customer.name}
      </Label>
      {/* Uncontrolled input: its text lives in the DOM node that belongs to this instance. */}
      <Input id={inputId} placeholder={`Note for ${customer.name}`} className="h-8 w-48" />
    </li>
  );
}

type KeyMode = 'index' | 'id';

function Demo() {
  const [customers, setCustomers] = useState<readonly Customer[]>([
    { id: 'c1', name: 'Amal' },
    { id: 'c2', name: 'Faris' },
    { id: 'c3', name: 'Huda' },
  ]);
  const [mode, setMode] = useState<KeyMode>('index');
  const [wrapper, setWrapper] = useState<'div' | 'section'>('div');
  const groupId = useId();

  function addTop() {
    const name = NAMES[nextNumber % NAMES.length] ?? 'New';
    const customer = { id: `c${nextNumber}`, name };
    nextNumber += 1;
    setCustomers((list) => [customer, ...list]);
  }

  const Wrapper = wrapper;
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <span id={groupId} className="text-sm font-medium">
          Key used for each row
        </span>
        <RadioGroup
          aria-labelledby={groupId}
          value={mode}
          onValueChange={(v) => setMode(v === 'id' ? 'id' : 'index')}
          className="flex gap-4"
        >
          <div className="flex items-center gap-2">
            <RadioGroupItem value="index" id={`${groupId}-index`} />
            <Label htmlFor={`${groupId}-index`}>key=&#123;index&#125;</Label>
          </div>
          <div className="flex items-center gap-2">
            <RadioGroupItem value="id" id={`${groupId}-id`} />
            <Label htmlFor={`${groupId}-id`}>key=&#123;customer.id&#125;</Label>
          </div>
        </RadioGroup>
      </div>
      <p className="text-sm text-muted-foreground">
        1. Type a note next to Amal. 2. Click &ldquo;Add at top&rdquo;. With index keys the note stays on row 1 (now a
        new customer) and the mount tags do not move. With id keys the note and the tag move with Amal.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={addTop}>Add at top</Button>
        <Button variant="outline" onClick={() => setCustomers((list) => [...list].reverse())}>
          Reverse
        </Button>
        <Button
          variant="outline"
          onClick={() => setCustomers((list) => list.slice(1))}
          disabled={customers.length === 0}
        >
          Remove first
        </Button>
        <Button variant="outline" onClick={() => setWrapper((w) => (w === 'div' ? 'section' : 'div'))}>
          Change wrapper type (&lt;{wrapper}&gt;)
        </Button>
      </div>
      <Wrapper role="group" aria-label="Customer rows">
        <ul className="grid gap-2">
          {customers.map((customer, index) => (
            <Row key={mode === 'id' ? customer.id : index} customer={customer} />
          ))}
        </ul>
      </Wrapper>
      <Callout tone="tip">
        &ldquo;Change wrapper type&rdquo; swaps <code>&lt;div&gt;</code> for <code>&lt;section&gt;</code> around the
        list. A different element type at the same position means React destroys the whole subtree: every mount tag
        changes and every note is lost, whatever the keys are.
      </Callout>
    </div>
  );
}

function Explanation() {
  return (
    <>
      <p>
        After a render, React has a new element tree and must turn the old fiber tree into it. A perfect tree diff costs
        O(n³). React uses two cheap rules instead, which make the diff O(n):
      </p>
      <ol>
        <li>
          <strong>Different type, different tree.</strong> If the element type at a position changes (<code>div</code>{' '}
          to <code>section</code>, or <code>UserCard</code> to <code>AdminCard</code>), React unmounts the old subtree
          with all its state and mounts a new one.
        </li>
        <li>
          <strong>Keys identify children.</strong> Among siblings, React matches old and new children by{' '}
          <code>key</code> (or by index when there is no key). A match with the same type keeps the instance, its state
          and its DOM node, and only updates props.
        </li>
      </ol>
      <Compare
        before={<CodeBlock code={`{rows.map((row, index) => (\n  <Row key={index} row={row} />\n))}`} />}
        after={<CodeBlock code={`{rows.map((row) => (\n  <Row key={row.id} row={row} />\n))}`} />}
        note="With index keys, inserting at the top shifts every row to a new index, so state stays at the old position and is shown next to the wrong data."
      />
      <h3>Keys as a reset button</h3>
      <p>
        A key does not have to be in a list. Changing the key of any element tells React &ldquo;this is a different
        thing&rdquo;, so it remounts it with fresh state. Atlas uses this on the lesson page:{' '}
        <code>key=&#123;lesson.id&#125;</code> resets a demo when you move to the next lesson.
      </p>
      <Callout tone="pitfall">
        Never use <code>Math.random()</code> or a new id made during render as a key: every render then remounts every
        row, which is slow and loses focus and input.
      </Callout>
    </>
  );
}

export default defineLesson({
  id: 'react-internals/reconciliation-and-keys',
  track: 'react-internals',
  order: 3,
  title: 'Reconciliation and keys',
  summary:
    'React keeps or replaces components by comparing type and key at each position; keys decide where state goes.',
  sayIt:
    'Reconciliation keeps a component when the type and key match at the same place; stable keys keep state with the item, and changing a key is the clean way to reset state.',
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/learn/pages/LessonPage.tsx',
      note: 'key={lesson.id} resets the demo state between lessons.',
    },
    {
      path: 'apps/portal/src/features/learn/components/DemoBoundary.tsx',
      note: 'A new key after "restart" remounts the crashed demo.',
    },
  ],
  questions: [
    {
      q: 'How does React reconcile two trees?',
      a: 'React compares the new elements with the current fibers position by position. If the type is different, it throws away the old subtree and builds a new one. If the type is the same, it keeps the instance and updates its props, then continues with the children. For lists, it matches children by key, so moved items keep their state. These rules give an O(n) algorithm instead of a full tree diff.',
      pocket: 'Same type and key: update in place. Different type: replace the subtree.',
    },
    {
      q: 'Why is using the array index as a key a problem?',
      a: 'The key tells React which item a component instance belongs to. With index keys, inserting, removing or sorting changes which item sits at each index, but React keeps the state at the old index. So input text, focus, or local state appears next to the wrong item, and more components re-render than needed. Index keys are acceptable only for static lists that never reorder or filter.',
      pocket: 'Index keys tie state to a position, not to the item.',
    },
    {
      q: "How can you reset a component's state from its parent?",
      a: 'Give it a key that changes when the state should reset, for example key={userId} on a profile form. When the key changes, React unmounts the old instance and mounts a new one, so all state and effects start fresh. This is cleaner than an effect that copies props into state. It is the official recommendation in the React docs.',
      pocket: 'Change the key to remount with fresh state.',
    },
  ],
});
