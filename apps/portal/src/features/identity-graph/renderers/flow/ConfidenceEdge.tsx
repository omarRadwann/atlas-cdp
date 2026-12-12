/**
 * WHAT   A custom React Flow edge: a straight line whose thickness and dash show the link's
 *        confidence, with a percentage label.
 * WHY    "How sure are we that this phone belongs to this person?" is the key fact on every
 *        identity link. Width (and a dashed line for weak links) shows it without reading;
 *        the label gives the exact number.
 * TOPIC  React Flow custom edges: `getStraightPath`, `BaseEdge` with a label; memo; showing
 *        data with more than colour.
 * HOW    `getStraightPath` turns the handle positions into an SVG path and a label point.
 *        `BaseEdge` draws the path plus an SVG text label with a background.
 *        Labels are skipped for big graphs (`showLabel`), because SVG text is costly.
 * TRADE-OFF  Straight lines cross more than curves, but read better in a force or radial
 *        layout, where there is no main direction.
 * SAY IT "A custom edge turns a data value (confidence) into width, dash and a label."
 * SEE    apps/portal/src/features/identity-graph/model/node-style.ts, learn/react-flow/custom-nodes-and-handles
 */
import { BaseEdge, getStraightPath, type EdgeProps } from '@xyflow/react';
import { memo, use } from 'react';
import { WEAK_LINK, formatConfidence, linkWidth } from '../../model/node-style.ts';
import { FlowActionsContext, type ConfidenceFlowEdge } from './flow-model.ts';

/**
 * Edge with confidence width and label.
 * @example const edgeTypes = { confidence: ConfidenceEdge };
 */
export const ConfidenceEdge = memo(function ConfidenceEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
}: EdgeProps<ConfidenceFlowEdge>) {
  const actions = use(FlowActionsContext);
  const [path, labelX, labelY] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  const confidence = data?.confidence ?? 1;
  const language = actions?.text.language ?? 'en';
  return (
    <BaseEdge
      id={id}
      path={path}
      style={{
        stroke: 'var(--muted-foreground)',
        strokeWidth: linkWidth(confidence),
        strokeDasharray: confidence < WEAK_LINK ? '6 4' : undefined,
        opacity: 0.75,
      }}
      {...(data?.showLabel
        ? {
            label: formatConfidence(confidence, language),
            labelX,
            labelY,
            labelStyle: { fill: 'var(--foreground)', fontSize: 10 },
            labelShowBg: true,
            labelBgStyle: { fill: 'var(--surface)' },
            labelBgPadding: [3, 1] as [number, number],
            labelBgBorderRadius: 3,
          }
        : {})}
    />
  );
});
