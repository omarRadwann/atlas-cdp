/**
 * WHAT   Lesson: the Visitor / interpreter idea, shown as three walkers over one rule tree.
 * WHY    A segment must be evaluated, shown as text and turned into a query. Writing three
 *        functions that walk the same tree keeps each job separate and the tree itself small.
 * TOPIC  Visitor / interpreter; discriminated unions; exhaustive `switch` with `assertNever`.
 * HOW    The tree is data: `Group` (AND/OR over children) or `Condition` (field, operator, value).
 *        `evaluate`, `toText` and `toQuery` each walk it with a `switch` on `node.kind`. The
 *        `default` branch calls `assertNever`, so adding a new node kind fails the build until
 *        every walker handles it. Edit a value or pick a customer and all three outputs change.
 * TRADE-OFF  Adding a new walker is easy (one function). Adding a new node kind touches every
 *        walker. With methods on node classes the costs are the other way round. TypeScript
 *        helps by pointing at each walker you forgot.
 *        Classic Visitor uses double dispatch (`node.accept(visitor)`); a `switch` on `kind` does
 *        the same job in TypeScript. Atlas's real `foldSegment` keeps a visitor OBJECT as well.
 * SAY IT "The tree is data and each interpreter is one function; assertNever makes sure none forgets a case."
 * SEE    packages/domain/src/segments/visitor.ts, packages/domain/src/core/assert-never.ts, learn/patterns/composite
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { assertNever } from '@atlas/domain';
import { Badge, Input, Label, Select } from '@atlas/ui';
import { useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose } from '../../components/index.ts';

// ---- The tree (data) -----------------------------------------------------------------------

type Field = 'country' | 'plan' | 'orders';
type Operator = 'eq' | 'gte';

interface Condition {
  readonly kind: 'condition';
  readonly id: number;
  readonly field: Field;
  readonly op: Operator;
  readonly value: string | number;
}
interface Group {
  readonly kind: 'group';
  readonly op: 'and' | 'or';
  readonly children: readonly RuleNode[];
}
type RuleNode = Condition | Group;

interface Customer {
  readonly name: string;
  readonly country: string;
  readonly plan: string;
  readonly orders: number;
}

// ---- Interpreter 1: evaluate ---------------------------------------------------------------

function fieldValue(customer: Customer, field: Field): string | number {
  switch (field) {
    case 'country':
      return customer.country;
    case 'plan':
      return customer.plan;
    case 'orders':
      return customer.orders;
    default:
      return assertNever(field);
  }
}

function evaluate(node: RuleNode, customer: Customer): boolean {
  switch (node.kind) {
    case 'condition': {
      const actual = fieldValue(customer, node.field);
      return node.op === 'eq' ? actual === node.value : Number(actual) >= Number(node.value);
    }
    case 'group':
      // WHY every/some: AND needs all children true, OR needs at least one.
      return node.op === 'and'
        ? node.children.every((child) => evaluate(child, customer))
        : node.children.some((child) => evaluate(child, customer));
    default:
      // Adding a third node kind makes `node` not `never` here, so this line stops compiling.
      return assertNever(node);
  }
}

// ---- Interpreter 2: toText -----------------------------------------------------------------

function toText(node: RuleNode): string {
  switch (node.kind) {
    case 'condition':
      return `${node.field} ${node.op === 'eq' ? 'is' : 'is at least'} ${node.value}`;
    case 'group':
      return `(${node.children.map(toText).join(` ${node.op.toUpperCase()} `)})`;
    default:
      return assertNever(node);
  }
}

// ---- Interpreter 3: toQuery (a SQL-like string; simulated, never sent anywhere) ------------

function quote(value: string | number): string {
  // PITFALL: never paste raw user text into a query. Doubling the quote is the minimum;
  // a real query builder uses parameters (Atlas's segmentToQuery returns { sql, params }).
  return typeof value === 'number' ? String(value) : `'${value.replaceAll("'", "''")}'`;
}

function toQuery(node: RuleNode): string {
  switch (node.kind) {
    case 'condition':
      return `${node.field} ${node.op === 'eq' ? '=' : '>='} ${quote(node.value)}`;
    case 'group':
      return `(${node.children.map(toQuery).join(` ${node.op.toUpperCase()} `)})`;
    default:
      return assertNever(node);
  }
}

// ---- Helpers for the editor ----------------------------------------------------------------

function collectConditions(node: RuleNode): readonly Condition[] {
  return node.kind === 'condition' ? [node] : node.children.flatMap(collectConditions);
}

function setValue(node: RuleNode, id: number, value: string | number): RuleNode {
  if (node.kind === 'condition') return node.id === id ? { ...node, value } : node;
  return { ...node, children: node.children.map((child) => setValue(child, id, value)) };
}

const INITIAL: RuleNode = {
  kind: 'group',
  op: 'and',
  children: [
    { kind: 'condition', id: 1, field: 'country', op: 'eq', value: 'EG' },
    {
      kind: 'group',
      op: 'or',
      children: [
        { kind: 'condition', id: 2, field: 'plan', op: 'eq', value: 'pro' },
        { kind: 'condition', id: 3, field: 'orders', op: 'gte', value: 3 },
      ],
    },
  ],
};

type CustomerKey = 'mona' | 'omar' | 'lina';
const CUSTOMERS: Record<CustomerKey, Customer> = {
  mona: { name: 'Mona (EG, free, 5 orders)', country: 'EG', plan: 'free', orders: 5 },
  omar: { name: 'Omar (EG, pro, 0 orders)', country: 'EG', plan: 'pro', orders: 0 },
  lina: { name: 'Lina (SA, pro, 9 orders)', country: 'SA', plan: 'pro', orders: 9 },
};
const CUSTOMER_OPTIONS = (Object.keys(CUSTOMERS) as CustomerKey[]).map((value) => ({
  value,
  label: CUSTOMERS[value].name,
}));

function Demo() {
  const [tree, setTree] = useState<RuleNode>(INITIAL);
  const [customerKey, setCustomerKey] = useState<CustomerKey>('mona');
  const customer = CUSTOMERS[customerKey];

  const matches = evaluate(tree, customer);

  return (
    <DemoFrame
      title="Three walkers, one tree"
      instructions="Change a value or pick another customer. evaluate, toText and toQuery all walk the same tree and answer at once."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor="visitor-customer">Sample customer</Label>
          <Select<CustomerKey>
            id="visitor-customer"
            aria-label="Sample customer"
            options={CUSTOMER_OPTIONS}
            value={customerKey}
            onValueChange={setCustomerKey}
          />
        </div>
        {collectConditions(tree).map((c) => (
          <div key={c.id} className="grid gap-1">
            <Label htmlFor={`visitor-cond-${c.id}`}>
              {c.field} {c.op === 'eq' ? 'is' : 'at least'}
            </Label>
            <Input
              id={`visitor-cond-${c.id}`}
              value={String(c.value)}
              inputMode={c.field === 'orders' ? 'numeric' : 'text'}
              onChange={(e) => {
                const raw = e.target.value;
                // Orders is numeric. An empty or bad number becomes 0 so the tree stays valid.
                const next = c.field === 'orders' ? (Number.isFinite(Number(raw)) ? Number(raw) : 0) : raw;
                setTree(setValue(tree, c.id, next));
              }}
            />
          </div>
        ))}
      </div>

      <div aria-live="polite" className="grid gap-2">
        <div className="flex items-center gap-2 text-sm">
          evaluate(tree, customer) =
          <Badge tone={matches ? 'success' : 'danger'}>{matches ? 'match' : 'no match'}</Badge>
        </div>
        <CodeBlock title="toText(tree)" code={toText(tree)} />
        <CodeBlock title="toQuery(tree) (simulated query text, not run anywhere)" code={toQuery(tree)} />
      </div>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Visitor</strong> pattern keeps the structure (the tree) separate from the operations on it. You can
        add a new operation without changing the node types.
      </p>
      <p>
        <strong>Classic form: double dispatch.</strong> In Java or C#, each node class has <code>accept(visitor)</code>,
        and a visitor has one method per node class (<code>visitGroup</code>, <code>visitCondition</code>). Calling{' '}
        <code>node.accept(v)</code> picks the method by the node&apos;s real class; inside,{' '}
        <code>v.visitGroup(this)</code> picks the method by the visitor&apos;s real class. Two calls, two choices: that
        is double dispatch. It exists because those languages choose a method by only one object.
      </p>
      <p>
        <strong>TypeScript form.</strong> A discriminated union already tells us the kind at run time, so a{' '}
        <code>switch</code> on <code>node.kind</code> replaces <code>accept</code>. A walker like this is also an{' '}
        <em>interpreter</em>: the tree is a small program, and each function runs it in its own way.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          <code>foldSegment</code> in <code>segments/visitor.ts</code> takes a <code>SegmentVisitor&lt;R&gt;</code>{' '}
          object with one method per node kind (<code>condition</code> and <code>group</code>). It writes the recursion
          once and passes each group the results of its children.
        </li>
        <li>
          <code>segmentToText</code> (a sentence) and <code>segmentToQuery</code> (SQL text plus parameters) are two
          visitors given to <code>foldSegment</code>.
        </li>
        <li>
          <code>evaluateSegment</code> (does this customer match?) is an interpreter with its own walk, because AND must
          stop at the first false. A fold always visits every node.
        </li>
        <li>
          The inner <code>switch</code> statements over field types and operators end with <code>assertNever</code> from{' '}
          <code>@atlas/domain</code>, so a new operator fails the build where it is not handled.
        </li>
      </ul>
      <Compare
        beforeNote="Methods on the node classes. Every new operation edits every node class, and the data is mixed with SQL and text code."
        before={`class Condition {
  evaluate(c: Customer) { /* ... */ }
  toText() { /* ... */ }
  toQuery() { /* SQL in a model class */ }
}
class Group {
  evaluate(c: Customer) { /* ... */ }
  toText() { /* ... */ }
  toQuery() { /* ... */ }
}`}
        afterNote="Nodes are data. Each operation is one function with one switch, so it reads top to bottom."
        after={`function toText(node: RuleNode): string {
  switch (node.kind) {
    case 'condition': return \`\${node.field} is \${node.value}\`;
    case 'group': return \`(\${node.children.map(toText).join(' AND ')})\`;
    default: return assertNever(node);
  }
}`}
      />
      <CodeBlock
        title="assertNever (packages/domain/src/core/assert-never.ts)"
        code={`export function assertNever(value: never, message = 'Unexpected value'): never {
  throw new Error(\`\${message}: \${JSON.stringify(value)}\`);
}`}
      />
      <p>
        <strong>Pitfall:</strong> without <code>default</code>, TypeScript only complains when the function must return
        a value (&quot;not all code paths return a value&quot;). A <code>switch</code> that only runs side effects, or a
        function whose return type allows <code>undefined</code>, compiles quietly when someone adds a node kind. Ending
        with <code>assertNever</code> gives an error at the exact switch, and a clear throw if bad data arrives at run
        time.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/visitor',
  track: 'patterns',
  title: 'Visitor and interpreter (evaluate, text, query)',
  summary: 'Walk one rule tree with three functions and use assertNever so a new node kind cannot be forgotten.',
  sayIt: 'The tree is data and each interpreter is one function; assertNever makes sure none of them forgets a case.',
  order: 70,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'packages/domain/src/segments/visitor.ts',
      note: 'foldSegment and SegmentVisitor: one method per node kind, the walk written once.',
    },
    {
      path: 'packages/domain/src/segments/text.ts',
      note: 'segmentToText: a visitor that turns the tree into a sentence.',
    },
    {
      path: 'packages/domain/src/segments/query.ts',
      note: 'segmentToQuery: a visitor that builds SQL text with parameters.',
    },
    {
      path: 'packages/domain/src/segments/evaluate.ts',
      note: 'evaluateSegment: an interpreter with its own short-circuit walk.',
    },
    { path: 'packages/domain/src/core/assert-never.ts', note: 'assertNever: the exhaustive-switch helper.' },
  ],
  questions: [
    {
      q: 'What is the Visitor pattern, and how would you do it in TypeScript?',
      a: 'Visitor separates operations from the data structure they work on, so a new operation does not change the node types. In classic OOP each node has an accept method and the visitor has one method per node class. In TypeScript I use a discriminated union and a switch on the kind field, or a visitor object with one method per kind. Atlas does the second: foldSegment walks the tree and calls the visitor. The tree stays plain data and each operation is easy to test.',
      pocket: 'Tree as data; each operation is a visitor or a switch on kind.',
    },
    {
      q: 'What is double dispatch, and why does the classic Visitor need it?',
      a: 'Double dispatch means the method that runs depends on two objects: the node and the visitor. Languages like Java choose a method by only one object, the one before the dot. So node.accept(visitor) first picks by the node class, and then visitor.visitGroup(this) picks by the visitor class. In TypeScript the kind field already tells us the node type, so one switch does the same job.',
      pocket: 'Two calls pick the method by node type and by visitor type.',
    },
    {
      q: 'What does assertNever do and why use it?',
      a: 'In the default branch of a switch, the value has type never only if every case was handled. assertNever takes a never parameter, so a forgotten case becomes a compile error. It also throws at run time, in case bad data arrives from outside. This turns "I forgot a case" from a hidden bug into a build failure.',
      pocket: 'Compile error if a union case is missing; throws if reached.',
    },
    {
      q: 'When is a visitor a bad fit?',
      a: 'It is easy to add a new operation but hard to add a new node kind, because every walker must change. If new node kinds appear often and operations rarely change, putting methods on the nodes is simpler. With TypeScript the cost is smaller, since assertNever lists each walker to update. I choose by asking which one changes more often.',
      pocket: 'Good when operations grow; costly when node kinds grow.',
    },
  ],
});
