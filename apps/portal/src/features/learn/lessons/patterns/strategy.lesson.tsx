/**
 * WHAT   Lesson: the Strategy pattern, shown as swappable graph layouts behind one interface.
 * WHY    "Replace a big if/else with an interface" is a common interview question. Atlas lays out
 *        pipelines and the identity graph, and each screen wants a different layout.
 * TOPIC  Strategy pattern; programming to an interface; Liskov substitution.
 * HOW    `LayoutStrategy` has one method: `layout(nodes, edges) => positions`. Three small
 *        strategies (grid, circle, layered by depth) implement it. A Select picks one and the
 *        same SVG component draws whatever positions it receives. The drawing code never asks
 *        which strategy made them.
 * TRADE-OFF  An interface adds a small layer. It pays off when there are two or more real
 *        variants, or when you want to test each variant alone.
 * SAY IT "Strategy puts each algorithm behind one interface, so callers swap behaviour without an if/else."
 * SEE    apps/portal/src/features/identity-graph/layout/types.ts, packages/domain/src/pipelines/layout.ts,
 *        apps/portal/src/features/copilot/engine/types.ts, learn/patterns/state-machine, learn/solid/liskov
 */
/* eslint-disable react-refresh/only-export-components -- a lesson file exports a lesson object by design; HMR does a full reload here. */
import { Select } from '@atlas/ui';
import { useState } from 'react';
import { defineLesson } from '../../types.ts';
import { CodeBlock, Compare, DemoFrame, Prose, Stat as KitStat, Toolbar } from '../../components/index.ts';

// ---- The pattern: one interface, three implementations -------------------------------------

interface Point {
  readonly x: number;
  readonly y: number;
}
interface DemoEdge {
  readonly source: string;
  readonly target: string;
}
type Positions = ReadonlyMap<string, Point>;

/** The contract every layout follows. The drawing code depends only on this. */
interface LayoutStrategy {
  readonly label: string;
  layout(nodes: readonly string[], edges: readonly DemoEdge[]): Positions;
}

const WIDTH = 320;
const HEIGHT = 200;
const PAD = 28;

/** Spreads `count` items evenly along `size`, keeping `PAD` free at both ends. */
function spread(index: number, count: number, size: number): number {
  if (count <= 1) return size / 2;
  return PAD + (index * (size - 2 * PAD)) / (count - 1);
}

const gridStrategy: LayoutStrategy = {
  label: 'Grid',
  layout(nodes) {
    const columns = Math.ceil(Math.sqrt(nodes.length));
    const rows = Math.ceil(nodes.length / columns);
    const result = new Map<string, Point>();
    nodes.forEach((id, i) => {
      result.set(id, { x: spread(i % columns, columns, WIDTH), y: spread(Math.floor(i / columns), rows, HEIGHT) });
    });
    return result;
  },
};

const circleStrategy: LayoutStrategy = {
  label: 'Circle',
  layout(nodes) {
    const radius = Math.min(WIDTH, HEIGHT) / 2 - PAD / 2;
    const result = new Map<string, Point>();
    nodes.forEach((id, i) => {
      // Start at the top (minus a quarter turn) and go clockwise.
      const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
      result.set(id, { x: WIDTH / 2 + radius * Math.cos(angle), y: HEIGHT / 2 + radius * Math.sin(angle) });
    });
    return result;
  },
};

/** Depth = the longest path from any start node. Works for graphs without cycles. */
function depthOf(nodes: readonly string[], edges: readonly DemoEdge[]): Map<string, number> {
  const depth = new Map<string, number>(nodes.map((id) => [id, 0]));
  // PITFALL: a cycle would never settle. The loop count caps the work at nodes.length passes.
  nodes.forEach(() => {
    for (const { source, target } of edges) {
      const next = (depth.get(source) ?? 0) + 1;
      if (next > (depth.get(target) ?? 0)) depth.set(target, next);
    }
  });
  return depth;
}

const layeredStrategy: LayoutStrategy = {
  label: 'Layered by depth',
  layout(nodes, edges) {
    const depth = depthOf(nodes, edges);
    const columns = new Map<number, string[]>();
    for (const id of nodes) {
      const d = depth.get(id) ?? 0;
      columns.set(d, [...(columns.get(d) ?? []), id]);
    }
    const columnCount = Math.max(...columns.keys()) + 1;
    const result = new Map<string, Point>();
    for (const [d, ids] of columns) {
      ids.forEach((id, row) =>
        result.set(id, { x: spread(d, columnCount, WIDTH), y: spread(row, ids.length, HEIGHT) }),
      );
    }
    return result;
  },
};

type StrategyId = 'grid' | 'circle' | 'layered';
// WHY a record: adding a strategy is one new entry here, and the Select reads its options from it.
const STRATEGIES: Record<StrategyId, LayoutStrategy> = {
  grid: gridStrategy,
  circle: circleStrategy,
  layered: layeredStrategy,
};
const OPTIONS = (Object.keys(STRATEGIES) as StrategyId[]).map((value) => ({ value, label: STRATEGIES[value].label }));

// ---- The demo graph (invented data) --------------------------------------------------------

const NODES = ['Ingest', 'Clean', 'Dedupe', 'Enrich', 'Score', 'Email', 'Ads'] as const;
const EDGES: readonly DemoEdge[] = [
  { source: 'Ingest', target: 'Clean' },
  { source: 'Clean', target: 'Dedupe' },
  { source: 'Clean', target: 'Enrich' },
  { source: 'Dedupe', target: 'Score' },
  { source: 'Enrich', target: 'Score' },
  { source: 'Score', target: 'Email' },
  { source: 'Score', target: 'Ads' },
];

/** Draws positions. It does not know which strategy produced them. */
function GraphSvg({ positions }: { positions: Positions }) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label="Graph drawn with the chosen layout"
      className="h-auto w-full max-w-xl rounded-md border bg-background"
    >
      {EDGES.map((edge) => {
        const a = positions.get(edge.source);
        const b = positions.get(edge.target);
        if (!a || !b) return null;
        return (
          <line
            key={`${edge.source}-${edge.target}`}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="currentColor"
            strokeOpacity={0.35}
          />
        );
      })}
      {NODES.map((id) => {
        const p = positions.get(id);
        if (!p) return null;
        return (
          <g key={id}>
            <circle cx={p.x} cy={p.y} r={5} className="fill-primary" />
            <text x={p.x} y={p.y - 9} textAnchor="middle" fontSize={9} fill="currentColor">
              {id}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Total length of all edges: a simple, live measure of how tangled a layout is. */
function totalEdgeLength(positions: Positions): number {
  let sum = 0;
  for (const edge of EDGES) {
    const a = positions.get(edge.source);
    const b = positions.get(edge.target);
    if (a && b) sum += Math.hypot(a.x - b.x, a.y - b.y);
  }
  return Math.round(sum);
}

function Demo() {
  const [id, setId] = useState<StrategyId>('layered');
  const strategy = STRATEGIES[id];
  // WHY derive in render: positions are a pure function of (strategy, graph). No state, no effect.
  const positions = strategy.layout(NODES, EDGES);

  return (
    <DemoFrame
      title="Swap the layout strategy"
      instructions="Pick a strategy. The same graph and the same SVG component redraw. Only the strategy object changes."
    >
      <Toolbar label="Layout">
        <div className="grid w-56 gap-1">
          <span className="text-xs font-medium text-muted-foreground">Strategy</span>
          <Select<StrategyId> aria-label="Layout strategy" options={OPTIONS} value={id} onValueChange={setId} />
        </div>
        <div aria-live="polite" className="flex gap-2">
          <KitStat label="Nodes" value={NODES.length} />
          <KitStat label="Edge length (px, computed)" value={totalEdgeLength(positions)} />
        </div>
      </Toolbar>
      <GraphSvg positions={positions} />
      <p className="text-xs text-muted-foreground">
        Active strategy: <strong>{strategy.label}</strong>. Same seven invented nodes each time.
      </p>
    </DemoFrame>
  );
}

function Explanation() {
  return (
    <Prose>
      <p>
        The <strong>Strategy pattern</strong> puts a family of algorithms behind one interface. The caller holds a
        strategy and calls its method. It does not care which one it has, so you can swap them at run time or in tests.
      </p>
      <h3>How Atlas uses it</h3>
      <ul>
        <li>
          The identity graph explorer has a <code>LayoutStrategy</code> interface in{' '}
          <code>identity-graph/layout/types.ts</code> with three strategies: force, radial and dagre. The page looks one
          up by id in <code>layout/registry.ts</code> and calls <code>strategy.layout(input)</code>.
        </li>
        <li>
          The pipeline canvas has its own <code>LayoutStrategy</code> in <code>@atlas/domain/pipelines</code>: a pure{' '}
          <code>layeredLayout</code> (built on <code>topologicalSort</code> from the graph helpers) and a{' '}
          <code>dagreLayout</code> in the portal. The &quot;Tidy up&quot; menu lists both.
        </li>
        <li>
          The co-pilot depends on a <code>CopilotEngine</code> interface. Today the strategy is a local parser; a
          server-side model could be another one behind the same <code>ask</code> method.
        </li>
        <li>
          Every strategy must work anywhere the interface is used. That is the Liskov rule: if one needs a special case
          in the caller, the interface is wrong.
        </li>
      </ul>
      <p>
        <strong>Strategy vs State.</strong> They look the same in code: an object behind an interface. The difference is
        who chooses. In Strategy, the <em>caller</em> (or the user, or the config) picks the algorithm, and the
        strategies do not know each other. In the State pattern, the object changes its own behaviour when its state
        changes, and each state usually decides which state comes next.
      </p>
      <Compare
        beforeNote="The caller knows every algorithm. A new layout means editing this function again."
        before={`function layout(kind: string, nodes, edges) {
  if (kind === 'grid') { /* 20 lines */ }
  else if (kind === 'circle') { /* 15 lines */ }
  else if (kind === 'layered') { /* 40 lines */ }
  // add 'force' here, retest everything
}`}
        afterNote="Each algorithm is one object. The caller only knows the interface."
        after={`interface LayoutStrategy {
  layout(nodes: string[], edges: Edge[]): Positions;
}
const strategies: Record<Id, LayoutStrategy> = {
  grid, circle, layered,
};
const positions = strategies[id].layout(nodes, edges);`}
      />
      <CodeBlock
        title="The caller never branches on the kind of strategy"
        code={`function GraphSvg({ positions }: { positions: Positions }) {
  // draws circles and lines; no idea how the positions were made
}`}
      />
      <p>
        Strategy and a plain function are close cousins. In TypeScript a strategy with one method can often be just a
        function type. Use an object when the strategy has a label, options or more than one method.
      </p>
    </Prose>
  );
}

export default defineLesson({
  id: 'patterns/strategy',
  track: 'patterns',
  title: 'Strategy pattern (swappable layouts)',
  summary: 'Put each algorithm behind one interface and swap it at run time, with graph layouts as the example.',
  sayIt: 'Strategy puts each algorithm behind one interface, so the caller swaps behaviour without an if/else.',
  order: 20,
  explanation: Explanation,
  demo: Demo,
  sourceLinks: [
    {
      path: 'apps/portal/src/features/identity-graph/layout/types.ts',
      note: 'The LayoutStrategy interface for the identity graph.',
    },
    {
      path: 'apps/portal/src/features/identity-graph/layout/registry.ts',
      note: 'force, radial and dagre strategies looked up by id.',
    },
    {
      path: 'packages/domain/src/pipelines/layout.ts',
      note: 'The pipeline LayoutStrategy and the pure layeredLayout strategy.',
    },
    {
      path: 'apps/portal/src/features/pipelines/layout/dagre-strategy.ts',
      note: 'dagreLayout and the list of strategies the toolbar offers.',
    },
    {
      path: 'apps/portal/src/features/copilot/engine/types.ts',
      note: 'CopilotEngine: the answer strategy the co-pilot UI depends on.',
    },
  ],
  questions: [
    {
      q: 'What is the Strategy pattern and when would you use it?',
      a: 'Strategy defines a family of interchangeable algorithms behind one interface. The caller holds a strategy and calls it without knowing which one it is. I use it when I have two or more real variants, such as layouts, sorting rules or pricing rules. It replaces a long if/else chain and lets me test each algorithm alone. It also lets the user or the config choose the algorithm at run time.',
      pocket: 'One interface, many algorithms, chosen at run time instead of an if/else.',
    },
    {
      q: 'How is Strategy different from just passing a function?',
      a: 'When the strategy has one method, a function type is the same idea with less code, and in TypeScript that is often best. I use an object when the strategy also has a name, options or several related methods. The idea is the same: the caller depends on a small contract, not on a concrete algorithm.',
      pocket: 'A one-method strategy is a function; use an object when it carries more.',
    },
    {
      q: 'How does Strategy connect to the Liskov substitution principle?',
      a: 'Liskov says any implementation must be usable wherever the interface is expected, without surprises. For layouts this means every strategy returns a position for every node and never throws on valid input. If the caller needs to check which strategy it has, the contract is too weak or one strategy breaks it. Swappable means the caller code has no special cases.',
      pocket: 'Every strategy must be a safe drop-in; no special cases in the caller.',
    },
    {
      q: 'What is the difference between Strategy and State?',
      a: 'The code shape is the same: an interface with several implementations. In Strategy, the client chooses the implementation, and the implementations do not know each other. In State, the object switches its own behaviour as its state changes, and states often choose the next state. A layout picker is Strategy. A connection that moves from connecting to open to reconnecting is State.',
      pocket: 'Strategy: the caller picks. State: the object switches itself.',
    },
  ],
});
