/**
 * WHAT   The line drawn while the user drags a new connection. It turns red over a wrong port
 *        and says WHY ("Segment store accepts profiles, not events").
 * WHY    A connection that silently refuses to snap feels broken. Explaining the rule while the
 *        user is still dragging teaches the data model on the spot.
 * TOPIC  React Flow: `connectionLineComponent`, `connectionStatus`, connection validation UX.
 * HOW    React Flow passes the start node and handle, the node and handle under the pointer
 *        (if any) and `connectionStatus` ('valid' | 'invalid' | null) computed with our
 *        `isValidConnection`. When it is invalid, we run the same domain check once more to get
 *        the reason and draw it as SVG text next to the pointer.
 *        The user may start from an INPUT handle and drag backwards; then source and target swap.
 * TRADE-OFF  The reason is computed again on every pointer move while over a wrong handle. The
 *        check is a few array scans, so this is cheap; we keep `isValidConnection` boolean-only
 *        because React Flow calls it for every handle in reach.
 * SAY IT "isValidConnection says yes or no; the custom connection line says why."
 * SEE    apps/portal/src/features/pipelines/model/connection.ts
 */
import { checkConnection, type PortType } from '@atlas/domain/pipelines';
import { getBezierPath, type ConnectionLineComponentProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import { describeRejection } from '../model/connection.ts';
import { toGraphLike, type PipelineFlowNode } from '../model/flow-types.ts';
import { useEditorStoreApi } from '../store.ts';

/**
 * Draws the in-progress connection and, over a wrong port, the reason it is refused.
 * @example <ReactFlow connectionLineComponent={ConnectionLine} />
 */
export function ConnectionLine({
  fromX,
  fromY,
  toX,
  toY,
  fromPosition,
  toPosition,
  fromNode,
  fromHandle,
  toNode,
  toHandle,
  connectionStatus,
}: ConnectionLineComponentProps<PipelineFlowNode>) {
  const { t } = useTranslation('pipelines');
  const store = useEditorStoreApi();
  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: toX,
    targetY: toY,
    targetPosition: toPosition,
  });

  let reason: string | null = null;
  if (connectionStatus === 'invalid' && toNode && toHandle) {
    const backwards = fromHandle.type === 'target';
    const { nodes, edges } = store.getState();
    const result = checkConnection(toGraphLike(nodes, edges), {
      source: backwards ? toNode.id : fromNode.id,
      sourcePort: backwards ? (toHandle.id ?? null) : (fromHandle.id ?? null),
      target: backwards ? fromNode.id : toNode.id,
      targetPort: backwards ? (fromHandle.id ?? null) : (toHandle.id ?? null),
    });
    if (!result.ok) {
      const message = describeRejection(result.error, (type: PortType) => t(`ports.${type}`));
      reason = t(message.key, { ...message.values });
    }
  }

  const invalid = connectionStatus === 'invalid';
  return (
    <g>
      <path
        d={path}
        fill="none"
        strokeWidth={2}
        className={invalid ? 'stroke-danger' : 'stroke-primary'}
        strokeDasharray={invalid ? '6 4' : undefined}
      />
      <circle cx={toX} cy={toY} r={4} className={invalid ? 'fill-danger' : 'fill-primary'} />
      {reason ? (
        <text
          x={toX + 12}
          y={toY - 12}
          className="fill-danger text-xs font-medium"
          // A halo in the page colour keeps the text readable over lines and nodes.
          style={{ paintOrder: 'stroke', stroke: 'var(--background)', strokeWidth: 4 }}
        >
          {reason}
        </text>
      ) : null}
    </g>
  );
}
