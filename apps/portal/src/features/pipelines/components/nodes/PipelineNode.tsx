/**
 * WHAT   The custom React Flow node used for EVERY pipeline kind: header, typed input and output
 *        handles, a problem marker and live run status.
 * WHY    15 kinds share one look and one behaviour. The kind's spec (ports, category) drives the
 *        rendering, so a new kind needs no new component.
 * TOPIC  React Flow: custom nodes and handles (`NodeProps`, `<Handle type position id>`);
 *        `memo`; per-node store subscriptions.
 * HOW    - Each input port is a `target` Handle on the left, each output a `source` Handle on the
 *          right. The handle `id` is the port id, so an edge knows exactly which port it uses.
 *          Several handles on one side are spread out with `top: n%`.
 *        - The node subscribes to ITS OWN run status (`s.run?.nodes[id]`). When node A finishes,
 *          only node A re-renders; the `nodes` array is not touched at all.
 *        - `memo`: React Flow re-renders a node when its props change; memo skips renders when
 *          the parent re-renders for unrelated reasons.
 *        PITFALL: interactive elements inside a node need the `nodrag` class, or a click on them
 *        starts a node drag. This node has none on purpose; editing happens in the side panel.
 * TRADE-OFF  The canvas keeps `direction: ltr` (React Flow sets it): data flows left to right
 *        in both languages, like a diagram. Only the text inside the node follows the page
 *        direction (`dir`), so Arabic labels align right.
 * SAY IT "One generic custom node reads the kind's spec; handles are the ports and their ids are the port ids."
 * SEE    apps/portal/src/features/pipelines/registry/presentation.ts, learn/react-flow/custom-nodes-and-handles
 */
import { getNodeKindSpec, type InputPortSpec, type OutputPortSpec, type PortType } from '@atlas/domain/pipelines';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { cn } from '@atlas/ui';
import { CircleCheck, LoaderCircle, TriangleExclamationPoint } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import type { PipelineFlowNode } from '../../model/flow-types.ts';
import { CATEGORY_ACCENT, KIND_ICONS, PORT_CLASS } from '../../registry/presentation.ts';
import { useEditorStore } from '../../store.ts';
import { useValidation } from '../../hooks/useValidation.ts';
import { numberFormat } from '@/shared/lib/intl.ts';

/** Vertical position of handle `index` out of `count`, as a CSS percentage. */
function handleTop(index: number, count: number): string {
  return `${((index + 1) / (count + 1)) * 100}%`;
}

/** The types a port carries, for labels and colours. */
function portTypes(port: InputPortSpec | OutputPortSpec): readonly PortType[] {
  if ('accepts' in port) return port.accepts;
  return typeof port.type === 'string' ? [port.type] : [];
}

function PipelineNodeView({ id, data, selected, isConnectable }: NodeProps<PipelineFlowNode>) {
  const { t, i18n } = useTranslation('pipelines');
  const spec = getNodeKindSpec(data.kind);
  const Icon = KIND_ICONS[data.kind];
  // A selector per node: this component re-renders only when ITS run state changes.
  const run = useEditorStore((s) => s.run?.nodes[id]);
  const issues = useValidation().byNode.get(id);
  const hasError = issues?.some((issue) => issue.severity === 'error') ?? false;
  const number = numberFormat(i18n.language);
  const typeName = (types: readonly PortType[]) =>
    types.length > 0 ? types.map((type) => t(`ports.${type}`)).join(' / ') : t('ports.any');

  return (
    <div
      dir={i18n.dir()}
      className={cn(
        'w-56 rounded-md border border-s-4 bg-surface text-surface-foreground shadow-sm',
        CATEGORY_ACCENT[spec.category],
        selected && 'ring-2 ring-ring ring-offset-1 ring-offset-background',
        hasError && 'border-danger',
      )}
    >
      <div className="flex items-start gap-2 p-3">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{data.label}</p>
          <p className="truncate text-xs text-muted-foreground">{t(`kinds.${data.kind}.name`)}</p>
        </div>
        {hasError ? (
          <TriangleExclamationPoint
            className="size-4 shrink-0 text-danger"
            aria-label={t('node.hasProblems')}
            role="img"
          />
        ) : null}
      </div>
      {run ? (
        <div className="flex items-center gap-1.5 border-t px-3 py-1.5 text-xs" data-testid="node-run-status">
          {run.status === 'running' ? (
            <LoaderCircle className="size-3 animate-spin motion-reduce:animate-none" aria-hidden />
          ) : null}
          {run.status === 'done' ? <CircleCheck className="size-3 text-success" aria-hidden /> : null}
          <span>
            {run.status === 'done'
              ? t('node.rows', { rowsIn: number.format(run.rowsIn ?? 0), rowsOut: number.format(run.rowsOut ?? 0) })
              : t(`runStatus.${run.status}`)}
          </span>
        </div>
      ) : null}

      {spec.inputs.map((port, index) => (
        <Handle
          key={port.id}
          id={port.id}
          type="target"
          position={Position.Left}
          isConnectable={isConnectable}
          style={{ top: handleTop(index, spec.inputs.length) }}
          className={cn('size-3! border-2! border-surface!', 'bg-muted-foreground!')}
          // WHY role="img": a plain div may not carry aria-label (axe: aria-prohibited-attr). The port is
          // a pointer target only (the keyboard path is the Connect form), so it is announced as an image.
          role="img"
          aria-label={t('handle.input', { port: t(`portNames.${port.id}`), types: typeName(portTypes(port)) })}
          title={t('handle.input', { port: t(`portNames.${port.id}`), types: typeName(portTypes(port)) })}
        />
      ))}
      {spec.outputs.map((port, index) => {
        const types = portTypes(port);
        const [first] = types;
        return (
          <Handle
            key={port.id}
            id={port.id}
            type="source"
            position={Position.Right}
            isConnectable={isConnectable}
            style={{ top: handleTop(index, spec.outputs.length) }}
            className={cn('size-3! border-2! border-surface!', first ? PORT_CLASS[first] : 'bg-muted-foreground!')}
            role="img"
            aria-label={t('handle.output', { types: typeName(types) })}
            title={t('handle.output', { types: typeName(types) })}
          />
        );
      })}
    </div>
  );
}

/**
 * The pipeline node component, memoised.
 * PITFALL: register it in a `nodeTypes` object defined at MODULE scope (see PipelineCanvas).
 * A new object on each render makes React Flow unmount and remount every node.
 * @example const nodeTypes = { pipeline: PipelineNode };
 */
export const PipelineNode = memo(PipelineNodeView);
