/**
 * WHAT   The custom React Flow nodes: one for people, one for identifiers (styled per type).
 * WHY    The default node is a plain box. Ours show the type (icon + colour + text), the value,
 *        an "expand" button, and take part in keyboard navigation.
 * TOPIC  React Flow custom nodes and handles; `memo` for nodes; roving tabindex; keyboard
 *        access for every pointer action.
 * HOW    - Each node is wrapped in `memo`, so it re-renders only when its own props change.
 *        - Handles sit invisibly in the centre: edges run centre to centre (a graph, not a flowchart).
 *        - The main <button> selects the node. Only the "active" node has tabIndex 0, all
 *          others -1 (roving tabindex): Tab enters the graph once, arrows move inside it.
 *        - Arrow keys ask the renderer for the nearest node in that direction; Enter
 *          expands; Space/click selects; Escape clears.
 *        - Callbacks and texts come from `FlowActionsContext` (see flow-model.ts).
 * TRADE-OFF  A focusable button per node is great for accessibility but is still a DOM node;
 *        that is part of why this renderer stops scaling around a few thousand nodes.
 * SAY IT "Custom nodes are memoized components; only the active node is a tab stop, arrows do the rest."
 * SEE    apps/portal/src/features/identity-graph/renderers/flow/flow-model.ts, learn/react-flow/custom-nodes-and-handles
 */
import { cn } from '@atlas/ui';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Plus } from 'lucide-react';
import { memo, use, type KeyboardEvent } from 'react';
import { directionFromKey } from '../../model/keyboard-nav.ts';
import { NODE_STYLE } from '../../model/node-style.ts';
import { FlowActionsContext, nodeDomId, type IdentityFlowNode } from './flow-model.ts';

// WHY inline styles: Tailwind cannot generate classes for colours known only at run time.
const CENTRE_HANDLE = { top: '50%', left: '50%', opacity: 0, pointerEvents: 'none' } as const;

function NodeBody({ id, data, round }: { id: string; data: IdentityFlowNode['data']; round: boolean }) {
  const actions = use(FlowActionsContext);
  if (!actions) throw new Error('Identity nodes must be rendered inside FlowRenderer');
  const style = NODE_STYLE[data.nodeType];
  const Icon = style.icon;
  const typeName = actions.text.typeName[data.nodeType];

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const direction = directionFromKey(event.key);
    if (direction) {
      event.preventDefault();
      // PITFALL: without stopPropagation React Flow would also handle the arrow (pan / move).
      event.stopPropagation();
      actions.navigate(data.index, direction);
    } else if (event.key === 'Enter' && actions.expand) {
      event.preventDefault();
      actions.expand(id);
    } else if (event.key === 'Escape') {
      // Same keys as the canvas renderer: Escape clears the selection.
      actions.select(null);
    }
  };

  return (
    // PITFALL: with nodesDraggable, nodesConnectable and elementsSelectable all false, React Flow
    // gives the node wrapper `pointer-events: none`, so mouse clicks fall through to the pane.
    // `pointer-events-auto` here turns them back on for our own buttons.
    <div
      dir={actions.text.dir}
      className={cn(
        'pointer-events-auto relative flex w-[180px] items-center gap-1 border bg-surface py-1.5 ps-2 pe-1 text-surface-foreground shadow-sm',
        round ? 'rounded-full' : 'rounded-md',
        data.isSelected && 'ring-2 ring-ring ring-offset-1 ring-offset-background',
      )}
      style={{ borderInlineStartColor: style.color, borderInlineStartWidth: 4 }}
    >
      <Handle type="target" position={Position.Left} isConnectable={false} style={CENTRE_HANDLE} />
      <Handle type="source" position={Position.Right} isConnectable={false} style={CENTRE_HANDLE} />
      <button
        id={nodeDomId(id)}
        type="button"
        tabIndex={data.active ? 0 : -1}
        aria-pressed={data.isSelected}
        className="nodrag nopan flex min-w-0 flex-1 items-center gap-2 rounded-sm text-start focus-visible:outline-2 focus-visible:outline-ring"
        onClick={() => actions.select(id)}
        onKeyDown={onKeyDown}
      >
        <Icon aria-hidden className="size-4 shrink-0" style={{ color: style.color }} />
        {/* WHY no aria-label: the visible text IS the name ("Rashid Fernandes Person"; the browser puts a
            space between the two blocks). An aria-label that differs from the visible text fails
            WCAG 2.5.3 (axe: label-content-name-mismatch): voice-control users must be able to say what they see. */}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium" dir="auto">
            {data.label}
          </span>
          <span className="block text-[11px] text-muted-foreground">{typeName}</span>
        </span>
      </button>
      {actions.expand ? (
        <button
          type="button"
          // The keyboard path for expand is Enter on the node; one tab stop per node is enough.
          tabIndex={-1}
          aria-label={actions.text.expand(data.label)}
          title={actions.text.expand(data.label)}
          className="nodrag nopan grid size-6 shrink-0 place-items-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={() => actions.expand?.(id)}
        >
          <Plus aria-hidden className="size-3.5" />
        </button>
      ) : null}
    </div>
  );
}

/**
 * Node for a person (a profile): round, like an avatar.
 * @example const nodeTypes = { person: PersonFlowNode };
 */
export const PersonFlowNode = memo(function PersonFlowNode({ id, data }: NodeProps<IdentityFlowNode>) {
  return <NodeBody id={id} data={data} round />;
});

/**
 * Node for an identifier (email, phone, device, cookie, loyalty id): square, coloured by type.
 * @example const nodeTypes = { email: IdentifierFlowNode, phone: IdentifierFlowNode };
 */
export const IdentifierFlowNode = memo(function IdentifierFlowNode({ id, data }: NodeProps<IdentityFlowNode>) {
  return <NodeBody id={id} data={data} round={false} />;
});
