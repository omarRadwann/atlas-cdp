/**
 * WHAT   Lesson: the Composite pattern, shown as a rule tree where a group holds rules or other groups.
 * WHY    Segment builders, file trees, menus and comments are trees. The skill is treating a leaf and a
 *        group the same way, so one recursive function handles any depth.
 * TOPIC  Composite pattern; discriminated unions; recursion; immutable tree updates.
 * HOW    `RuleNode = Group | Condition`. A `Group` has `op` ('and' | 'or') and `children`. `count` and
 *        `depth` are written once, recursively, and work for a single condition and for a deep tree.
 *        A recursive component renders the tree. Buttons add a rule or a nested group; updates
 *        build new objects along the path and never change the old tree.
 * TRADE-OFF  Recursion is elegant, but a very deep tree can overflow the stack and is hard to read in
 *        the UI. Atlas caps the segment tree at 4 group levels (`MAX_GROUP_DEPTH` in tree.ts).
 * SAY IT "Composite means a group and a leaf share one type, so recursion handles every depth."
 * SEE    packages/domain/src/segments/types.ts, packages/domain/src/segments/tree.ts,
 *        apps/portal/src/features/segments/components/RuleGroupEditor.tsx, learn/patterns/visitor
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Badge, Button } from '@atlas/ui';
import { useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat } from '../../components/index.ts';

// ---- The composite: one union for leaves and groups ----------------------------------------

interface Condition {
  readonly kind: 'condition';
  readonly id: number;
  readonly text: string;
}
interface Group {
  readonly kind: 'group';
  readonly id: number;
  readonly op: 'and' | 'or';
  readonly children: readonly RuleNode[];
}
type RuleNode = Condition | Group;

/** How many conditions are in this node? A leaf is 1; a group is the sum of its children. */
function count(node: RuleNode): number {
  if (node.kind === 'condition') return 1;
  return node.children.reduce((sum, child) => sum + count(child), 0);
}

/** How many levels deep? A leaf is 0; an empty group is 1. */
function depth(node: RuleNode): number {
  if (node.kind === 'condition') return 0;
  return 1 + node.children.reduce((deepest, child) => Math.max(deepest, depth(child)), 0);
}

function countGroups(node: RuleNode): number {
  if (node.kind === 'condition') return 0;
  return 1 + node.children.reduce((sum, child) => sum + countGroups(child), 0);
}

// ---- Immutable updates: copy the path, share the rest --------------------------------------

function updateGroup(group: Group, groupId: number, change: (group: Group) => Group): Group {
  if (group.id === groupId) return change(group);
  return {
    ...group,
    children: group.children.map((child) => (child.kind === 'group' ? updateGroup(child, groupId, change) : child)),
  };
}

function removeNode(node: Group, id: number): Group {
  return {
    ...node,
    children: node.children
      .filter((child) => child.id !== id)
      .map((child) => (child.kind === 'group' ? removeNode(child, id) : child)),
  };
}

const SAMPLE_RULES = ['country is EG', 'plan is pro', 'orders at least 3', 'email is verified', 'seen in last 30 days'];

const INITIAL: Group = {
  kind: 'group',
  id: 1,
  op: 'and',
  children: [
    { kind: 'condition', id: 2, text: 'country is EG' },
    {
      kind: 'group',
      id: 3,
      op: 'or',
      children: [
        { kind: 'condition', id: 4, text: 'plan is pro' },
        { kind: 'condition', id: 5, text: 'orders at least 3' },
      ],
    },
  ],
};

// ---- A recursive component -----------------------------------------------------------------

interface TreeActions {
  readonly addRule: (groupId: number) => void;
  readonly addGroup: (groupId: number) => void;
  readonly toggleOp: (groupId: number) => void;
  readonly remove: (id: number) => void;
}

function RuleView({ node, actions, isRoot }: { node: RuleNode; actions: TreeActions; isRoot: boolean }) {
  if (node.kind === 'condition') {
    return (
      <li className="flex list-none items-center gap-2 rounded-md border bg-background px-2 py-1 text-sm">
        <span className="flex-1">{node.text}</span>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Remove rule ${node.text}`}
          onClick={() => actions.remove(node.id)}
        >
          Remove
        </Button>
      </li>
    );
  }
  const label = `group ${node.id}`;
  return (
    <li className="grid list-none gap-2 rounded-md border bg-surface p-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="primary">{node.op.toUpperCase()}</Badge>
        <span className="text-xs text-muted-foreground">{label}</span>
        <Button
          size="sm"
          variant="outline"
          aria-label={`Switch ${label} between AND and OR`}
          onClick={() => actions.toggleOp(node.id)}
        >
          Switch AND/OR
        </Button>
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Add rule to ${label}`}
          onClick={() => actions.addRule(node.id)}
        >
          Add rule
        </Button>
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Add nested group to ${label}`}
          onClick={() => actions.addGroup(node.id)}
        >
          Add group
        </Button>
        {isRoot ? null : (
          <Button size="sm" variant="ghost" aria-label={`Remove ${label}`} onClick={() => actions.remove(node.id)}>
            Remove
          </Button>
        )}
      </div>
      <ul aria-label={`Children of ${label}`} className="grid gap-2 border-s ps-3">
        {node.children.length === 0 ? <li className="list-none text-xs text-muted-foreground">Empty group.</li> : null}
        {node.children.map((child) => (
          // The component renders itself: this is the whole trick of Composite in React.
          <RuleView key={child.id} node={child} actions={actions} isRoot={false} />
        ))}
      </ul>
    </li>
  );
}

function Demo() {
  const [tree, setTree] = useState<Group>(INITIAL);
  const [nextId, setNextId] = useState(6);

  const actions: TreeActions = {
    addRule: (groupId) => {
      const text = SAMPLE_RULES[nextId % SAMPLE_RULES.length] ?? 'country is EG';
      const rule: Condition = { kind: 'condition', id: nextId, text };
      setTree(updateGroup(tree, groupId, (g) => ({ ...g, children: [...g.children, rule] })));
      setNextId(nextId + 1);
    },
    addGroup: (groupId) => {
      const group: Group = { kind: 'group', id: nextId, op: 'or', children: [] };
      setTree(updateGroup(tree, groupId, (g) => ({ ...g, children: [...g.children, group] })));
      setNextId(nextId + 1);
    },
    toggleOp: (groupId) => {
      setTree(updateGroup(tree, groupId, (g) => ({ ...g, op: g.op === 'and' ? 'or' : 'and' })));
    },
    remove: (id) => setTree(removeNode(tree, id)),
  };

  const leaf: RuleNode = { kind: 'condition', id: 0, text: 'a single rule' };

  return (
    <DemoFrame
      title="Grow a rule tree"
      instructions="Add rules and nested groups, then watch the numbers. The same count and depth functions answer for a lone rule and for the whole tree."
    >
      <div aria-live="polite" className="flex flex-wrap gap-2">
        <Stat label="count(root)" value={count(tree)} />
        <Stat label="depth(root)" value={depth(tree)} />
        <Stat label="groups" value={countGroups(tree)} />
        <Stat label="count(single rule)" value={count(leaf)} />
        <Stat label="depth(single rule)" value={depth(leaf)} />
      </div>
      <ul aria-label="Rule tree" className="grid gap-2">
        <RuleView node={tree} actions={actions} isRoot />
      </ul>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Composite pattern</strong> builds a tree where a container and a single item share one type. A
        caller can treat both the same way: ask a node for something and, if it is a group, it asks its children.
      </p>
      <p>
        In classic OOP, the leaf class and the group class implement one interface, for example <code>count()</code>,
        and the group&apos;s version loops over its children. In TypeScript we often write the same idea data-first: a
        discriminated union for the nodes, and plain recursive functions over it.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          The segment rule tree in <code>packages/domain/src/segments/types.ts</code>: a <code>SegmentGroup</code> has
          an AND/OR <code>op</code>, a <code>not</code> flag and <code>children</code>, and each child is a condition or
          another group.
        </li>
        <li>
          <code>tree.ts</code> has recursive helpers such as <code>countConditions</code> and <code>groupDepth</code>,
          and immutable edits that copy only the path to the change. It also caps the tree: at most 4 group levels and
          40 conditions.
        </li>
        <li>
          <code>RuleGroupEditor</code> is a recursive component: for each child it renders a condition row or itself.
        </li>
        <li>
          <code>combineCommands</code> in <code>domain/history/history.ts</code> builds one command from two. The result
          is a command too, so you can combine it again. That is Composite applied to commands.
        </li>
        <li>
          The rule tree is a <em>discriminated union</em> (<code>kind: &apos;group&apos; | &apos;condition&apos;</code>
          ), so TypeScript narrows each branch and a missing case is a compile error.
        </li>
      </ul>
      <Compare
        beforeNote="Fixed levels: a group of rules, and nothing deeper. Needs new code for every new level."
        before={`interface Segment {
  op: 'and' | 'or';
  rules: Condition[];   // only leaves
}
const count = (s: Segment) => s.rules.length;`}
        afterNote="A group holds nodes, and a node is a group or a condition. One function handles any depth."
        after={`type RuleNode = Condition | Group;
interface Group { kind: 'group'; op: 'and' | 'or'; children: RuleNode[] }

const count = (n: RuleNode): number =>
  n.kind === 'condition' ? 1
    : n.children.reduce((s, c) => s + count(c), 0);`}
      />
      <CodeBlock
        title="Immutable update: copy the path to the changed group, share everything else"
        code={`function updateGroup(group, groupId, change) {
  if (group.id === groupId) return change(group);
  return { ...group, children: group.children.map((c) =>
    c.kind === 'group' ? updateGroup(c, groupId, change) : c) };
}`}
      />
      <p>
        <strong>Pitfall:</strong> use stable ids as React keys, never the array index. If the user removes a group from
        the middle, an index key would move the inputs inside the next group to the wrong rows.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/composite',
  track: 'patterns',
  title: 'Composite pattern (the segment rule tree)',
  summary: 'Treat a group and a single rule as one type, so recursive functions and components work at any depth.',
  sayIt: 'Composite means a group and a leaf share one type, so one recursive function handles every depth.',
  order: 60,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/segments/types.ts',
      note: 'SegmentNode = SegmentGroup | SegmentCondition: the composite tree.',
    },
    {
      path: 'packages/domain/src/segments/tree.ts',
      note: 'Recursive helpers, immutable path edits and the depth limit.',
    },
    {
      path: 'apps/portal/src/features/segments/components/RuleGroupEditor.tsx',
      note: 'The recursive component: a group renders condition rows and nested groups.',
    },
    {
      path: 'packages/domain/src/history/history.ts',
      note: 'combineCommands: a command made of two commands is still a command.',
    },
  ],
  questions: [
    {
      q: 'What is the Composite pattern?',
      a: 'Composite lets you treat a single object and a group of objects in the same way. A group holds children, and each child is either a leaf or another group. Because both share one type, a function like count or render can call itself on the children. A file system and a rule tree are good examples.',
      pocket: 'Leaf and group share a type, so you recurse over children.',
    },
    {
      q: 'How do you model a rule tree in TypeScript?',
      a: 'I use a discriminated union: a Condition with kind condition, and a Group with kind group, an operator and a list of children that are RuleNode values. Checking node.kind narrows the type in each branch. If I add a new kind later and use a switch with assertNever, the compiler shows every function I must update.',
      pocket: 'A discriminated union with a kind field; narrow by kind.',
    },
    {
      q: 'How do you update a deep tree without mutating it?',
      a: 'I write a recursive function that returns a new node. If the node is the target, it returns the changed copy. Otherwise it returns a copy with its children mapped through the same function. Untouched branches keep the same reference, so memoized components below them do not re-render. Libraries like Immer do the same with less code.',
      pocket: 'Copy the path to the change; share the rest.',
    },
  ],
});
