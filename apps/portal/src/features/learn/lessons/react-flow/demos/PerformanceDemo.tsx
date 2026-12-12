/**
 * WHAT   Demo: the four React Flow performance habits, each behind a switch, with render and
 *        mount counters so you can see the cost of the bad version.
 * WHY    A canvas with hundreds of nodes re-renders on every drag frame. Small mistakes
 *        (a new nodeTypes object, a store read without a selector) multiply by the node count.
 * TOPIC  React Flow performance: stable `nodeTypes`, `memo` on custom nodes, narrow store
 *        selectors (`useViewportStore`), `onlyRenderVisibleElements`.
 * HOW    100 counter nodes. Each node shows a RenderCounter; a separate line counts mounts.
 *        - "Stable nodeTypes" off: we pass a NEW wrapper component on each render, so React sees
 *          a new component type and REMOUNTS every node (watch the mount count jump).
 *        - "memo" on: a node whose props did not change skips its render.
 *        - "Narrow selector" on: the zoom box reads only the rounded zoom; off: it reads the
 *          whole viewport store and re-renders on every pan frame.
 *        - "Only render visible": nodes outside the viewport are not in the DOM.
 * TRADE-OFF  memo and selectors add a little code and comparison cost; they pay off only for
 *        components that render often. Measure with the counters (or the Profiler) first.
 * SAY IT "Keep nodeTypes stable, memoize custom nodes, select the smallest slice of the store."
 * SEE    learn/react-flow/performance, learn/react-internals/memo-and-friends
 */
import { Button } from '@atlas/ui';
import {
  Background,
  Panel,
  ReactFlow,
  useViewportStore,
  type Node,
  type NodeProps,
  type OnNodesChange,
} from '@xyflow/react';
import { memo, useEffect, useState, useSyncExternalStore } from 'react';
import { LabeledSwitch, RenderCounter } from '../../../components/index.ts';
import { FlowFrame } from './kit.tsx';

type CounterNodeType = Node<{ label: string }, 'counter'>;

// --- A tiny external store that counts node mounts (published after commit, never during render).
let mounts = 0;
const mountListeners = new Set<() => void>();
const mountStore = {
  subscribe: (listener: () => void) => {
    mountListeners.add(listener);
    return () => {
      mountListeners.delete(listener);
    };
  },
  getSnapshot: () => mounts,
  add: () => {
    mounts += 1;
    for (const listener of mountListeners) listener();
  },
  reset: () => {
    mounts = 0;
    for (const listener of mountListeners) listener();
  },
};

function CounterNode({ data }: NodeProps<CounterNodeType>) {
  // Runs once per mount: a remount (new component type) counts again.
  useEffect(() => mountStore.add(), []);
  return (
    <div className="grid gap-1 rounded-md border bg-surface px-2 py-1 text-xs shadow-sm">
      <span className="font-medium">{data.label}</span>
      <RenderCounter label="r" />
    </div>
  );
}
const MemoCounterNode = memo(CounterNode);

// Stable: created once, at module level.
const plainTypes = { counter: CounterNode };
const memoTypes = { counter: MemoCounterNode };

function MountCount() {
  const value = useSyncExternalStore(mountStore.subscribe, mountStore.getSnapshot, mountStore.getSnapshot);
  return (
    <p className="text-sm" aria-live="polite">
      Node mounts so far: <strong className="tabular-nums">{value}</strong>
    </p>
  );
}

/** Narrow selector: re-renders only when the rounded zoom changes. */
function ZoomNarrow() {
  const zoom = useViewportStore((state) => Math.round(state.transform[2] * 10) / 10);
  return (
    <div className="grid gap-1 rounded-md border bg-surface p-2 text-xs">
      <span>Zoom {zoom.toFixed(1)} (narrow selector)</span>
      <RenderCounter label="zoom box" />
    </div>
  );
}

/** No selector: subscribes to the whole viewport store, so every pan frame re-renders it. */
function ZoomWholeStore() {
  const viewport = useViewportStore();
  return (
    <div className="grid gap-1 rounded-md border bg-surface p-2 text-xs">
      <span>Zoom {viewport.transform[2].toFixed(1)} (whole store)</span>
      <RenderCounter label="zoom box" />
    </div>
  );
}

const initialNodes: CounterNodeType[] = Array.from({ length: 100 }, (_, index) => ({
  id: `c${String(index)}`,
  type: 'counter',
  position: { x: (index % 10) * 120, y: Math.floor(index / 10) * 80 },
  data: { label: `Node ${String(index + 1)}` },
}));

/** The performance demo. @example <PerformanceDemo /> */
export default function PerformanceDemo() {
  const [nodes, setNodes] = useState<CounterNodeType[]>(initialNodes);
  const [stableTypes, setStableTypes] = useState(true);
  const [useMemoNodes, setUseMemoNodes] = useState(true);
  const [narrow, setNarrow] = useState(true);
  const [onlyVisible, setOnlyVisible] = useState(false);
  const [ticks, setTicks] = useState(0);

  const onNodesChange: OnNodesChange<CounterNodeType> = (changes) => setNodes((current) => changes.applyTo(current));

  const NodeView = useMemoNodes ? MemoCounterNode : CounterNode;
  const nodeTypes = stableTypes
    ? useMemoNodes
      ? memoTypes
      : plainTypes
    : // The classic mistake, on purpose: a new wrapper component on every render.
      { counter: (props: NodeProps<CounterNodeType>) => <NodeView {...props} /> };

  return (
    <div className="grid gap-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <LabeledSwitch label="Stable nodeTypes (module level)" checked={stableTypes} onCheckedChange={setStableTypes} />
        <LabeledSwitch label="memo() on the custom node" checked={useMemoNodes} onCheckedChange={setUseMemoNodes} />
        <LabeledSwitch label="Narrow selector for the zoom box" checked={narrow} onCheckedChange={setNarrow} />
        <LabeledSwitch
          label="onlyRenderVisibleElements"
          hint="Zoom in: nodes outside the view leave the DOM."
          checked={onlyVisible}
          onCheckedChange={setOnlyVisible}
        />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={() => setTicks((t) => t + 1)}>
          Re-render the parent ({ticks})
        </Button>
        <Button size="sm" variant="ghost" onClick={mountStore.reset}>
          Reset mount count
        </Button>
        <MountCount />
      </div>
      <FlowFrame label="Performance canvas with 100 nodes">
        <ReactFlow<CounterNodeType>
          nodes={nodes}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onlyRenderVisibleElements={onlyVisible}
          fitView
        >
          <Background />
          <Panel position="top-right">{narrow ? <ZoomNarrow /> : <ZoomWholeStore />}</Panel>
        </ReactFlow>
      </FlowFrame>
      <p className="text-sm text-muted-foreground">
        Try: press &ldquo;Re-render the parent&rdquo; with stable nodeTypes off and watch the mount count grow by 100.
        Pan the canvas with each selector setting and compare the zoom box counter. Drag one node with memo on and off
        and compare the other nodes&apos; counters.
      </p>
    </div>
  );
}
