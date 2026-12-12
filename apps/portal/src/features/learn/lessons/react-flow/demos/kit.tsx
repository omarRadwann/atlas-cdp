/**
 * WHAT   Small shared pieces for the React Flow lesson demos: a fixed-height canvas frame, a
 *        node picker for keyboard users, and a status line.
 * WHY    Six demos need the same frame. A canvas needs a parent with a real height, and every
 *        pointer action (drag to connect) needs a keyboard path (pick two nodes, press a button).
 * TOPIC  React Flow: the parent must have a size; accessibility of canvas UIs; lazy CSS.
 * HOW    This file imports the React Flow stylesheet. It is only reached through the lazy demo
 *        modules, so the CSS and the library load when a React Flow lesson opens, not before.
 *        The canvas keeps `dir="ltr"`: x grows to the right in a graph, in every language.
 * TRADE-OFF  We use the library's default stylesheet instead of theming every part with tokens,
 *        as the pipelines and identity-graph canvases also do.
 * SAY IT "A canvas needs a sized parent and a keyboard path for every drag."
 * SEE    apps/portal/vite.config.ts (react-flow chunk), learn/react-flow/controlled-flow
 */
import '@xyflow/react/style.css';
import { Select, cn } from '@atlas/ui';
import type { ReactNode } from 'react';

export interface FlowFrameProps {
  children: ReactNode;
  /** Short description for screen readers, e.g. "Pipeline canvas with 4 nodes". */
  label: string;
  className?: string;
}

/**
 * A bordered, fixed-height box for a React Flow canvas.
 * @example <FlowFrame label="Demo canvas"><ReactFlow nodes={nodes} edges={edges} /></FlowFrame>
 * PITFALL: React Flow measures its parent. A parent with height 0 shows an empty canvas.
 */
export function FlowFrame({ children, label, className }: FlowFrameProps) {
  return (
    <div
      role="region"
      aria-label={label}
      dir="ltr"
      className={cn('h-80 w-full overflow-hidden rounded-md border bg-background text-foreground', className)}
    >
      {children}
    </div>
  );
}

export interface NodePickerProps<V extends string> {
  label: string;
  value: V | undefined;
  options: readonly { value: V; label: string }[];
  onChange: (value: V) => void;
}

/**
 * A labelled select of node ids: the keyboard path for "click a node".
 * @example <NodePicker label="From" value={from} options={nodeOptions} onChange={setFrom} />
 */
export function NodePicker<V extends string>({ label, value, options, onChange }: NodePickerProps<V>) {
  return (
    <label className="grid gap-1 text-xs font-medium">
      {label}
      <Select<V> aria-label={label} value={value} options={options} onValueChange={onChange} className="w-40" />
    </label>
  );
}

/**
 * A polite live line for results such as "Connection refused: it would create a cycle."
 * @example <Status tone="danger">Refused</Status>
 */
export function Status({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'success' | 'danger';
}) {
  return (
    <p
      aria-live="polite"
      className={cn(
        'min-h-6 text-sm',
        tone === 'success' && 'text-success',
        tone === 'danger' && 'text-danger',
        tone === 'neutral' && 'text-muted-foreground',
      )}
    >
      {children}
    </p>
  );
}
