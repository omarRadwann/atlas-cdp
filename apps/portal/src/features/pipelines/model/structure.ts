/**
 * WHAT   A memoised selector that returns the pipeline's STRUCTURE (nodes' data and edges'
 *        endpoints) and keeps the same object while only positions or selection change.
 * WHY    Validation does not care where a node is. Without this, dragging a node (60 store
 *        updates per second) would re-run validation and re-render the problems panel on every frame.
 * TOPIC  Derived state; selector memoisation with a custom equality check; React Flow performance.
 * HOW    Each call compares the new arrays with the previous ones item by item: same node ids
 *        and the same `data` object (a drag copies the node but keeps its `data` reference), and
 *        the same edge ends. If nothing structural changed, it returns the previous result, so
 *        Zustand's `Object.is` check sees "no change" and the component does not re-render.
 * TRADE-OFF  The comparison itself is O(nodes + edges) per store update. That is far cheaper than
 *        validating and rendering, but it is not free; a store that tracked a "structure
 *        version" counter would be O(1), at the cost of remembering to bump it everywhere.
 * SAY IT "A selector that returns a stable reference is how you stop a fast-changing store from re-rendering slow consumers."
 * SEE    apps/portal/src/features/pipelines/hooks/useValidation.ts, learn/react-flow/performance
 */
import type { GraphLike } from '@atlas/domain/pipelines';
import type { EditorState } from '../store.ts';
import { fromFlowEdge, fromFlowNode, type PipelineFlowEdge, type PipelineFlowNode } from './flow-types.ts';

function sameNodes(a: readonly PipelineFlowNode[], b: readonly PipelineFlowNode[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((node, i) => node.id === b[i]?.id && node.data === b[i].data);
}

function sameEdges(a: readonly PipelineFlowEdge[], b: readonly PipelineFlowEdge[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((edge, i) => {
    const other = b[i];
    return (
      edge.id === other?.id &&
      edge.source === other.source &&
      edge.target === other.target &&
      edge.sourceHandle === other.sourceHandle &&
      edge.targetHandle === other.targetHandle
    );
  });
}

/**
 * Creates one memoised structure selector. Create it once per component (e.g. in `useState`).
 * @example
 * const [selectStructure] = useState(createStructureSelector);
 * const graph = useEditorStore(selectStructure);
 */
export function createStructureSelector(): (state: EditorState) => GraphLike {
  let nodes: readonly PipelineFlowNode[] = [];
  let edges: readonly PipelineFlowEdge[] = [];
  let result: GraphLike = { nodes: [], edges: [] };
  return (state) => {
    if (sameNodes(state.nodes, nodes) && sameEdges(state.edges, edges)) return result;
    nodes = state.nodes;
    edges = state.edges;
    result = { nodes: state.nodes.map(fromFlowNode), edges: state.edges.map(fromFlowEdge) };
    return result;
  };
}
