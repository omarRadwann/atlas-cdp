/**
 * WHAT   The custom edge: a bezier line, a delete button when selected, and a moving dash while
 *        data flows through it during a run.
 * WHY    Users need a visible, keyboard-reachable way to remove one connection, and feedback
 *        that data is moving.
 * TOPIC  React Flow: custom edges (`EdgeProps`, `BaseEdge`, `getBezierPath`, `EdgeLabelRenderer`).
 * HOW    `getBezierPath` returns the SVG path and the label point (the middle of the curve).
 *        HTML (our button) cannot live inside the SVG, so `EdgeLabelRenderer` portals it into a
 *        div layer above the edges; we place it with a CSS transform at the label point.
 *        The `nodrag nopan` classes stop a click on the button from dragging or panning.
 *        "Flowing" is read from the store with a selector that returns a boolean, so the edge
 *        re-renders only when that boolean flips.
 * TRADE-OFF  The button shows only for a selected edge, to keep the canvas calm. Keyboard users
 *        Tab to the edge, press Enter to select it, then Delete (or Tab to the button).
 * SAY IT "Edge labels and buttons are HTML in EdgeLabelRenderer, positioned at the path's midpoint."
 * SEE    apps/portal/src/features/pipelines/components/PipelineCanvas.tsx
 */
import { IconButton, cn } from '@atlas/ui';
import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react';
import { X } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { PipelineFlowEdge } from '../../model/flow-types.ts';
import { useEditorActions, useEditorStore } from '../../store.ts';

function PipelineEdgeView({
  id,
  source,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  markerEnd,
}: EdgeProps<PipelineFlowEdge>) {
  const { t } = useTranslation('pipelines');
  const { removeEdges } = useEditorActions();
  const readOnly = useEditorStore((s) => s.readOnly);
  // Data "flows" on an edge once its source node has started, while the run is going.
  const flowing = useEditorStore(
    (s) => s.run?.status === 'running' && (s.run.nodes[source]?.status ?? 'pending') !== 'pending',
  );
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        {...(markerEnd === undefined ? {} : { markerEnd })}
        className={cn(
          flowing && 'stroke-primary! [stroke-dasharray:6_4] motion-safe:[animation:dashdraw_0.6s_linear_infinite]',
          selected && 'stroke-primary! stroke-[2.5]!',
        )}
      />
      {selected && !readOnly ? (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-auto absolute"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            <IconButton
              label={t('edge.delete')}
              icon={<X />}
              size="sm"
              variant="outline"
              className="rounded-full bg-surface shadow-sm"
              onClick={() => {
                removeEdges([id]);
              }}
            />
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

/**
 * The pipeline edge component, memoised. Registered in a module-scope `edgeTypes` object.
 * @example const edgeTypes = { pipeline: PipelineEdge };
 */
export const PipelineEdge = memo(PipelineEdgeView);
