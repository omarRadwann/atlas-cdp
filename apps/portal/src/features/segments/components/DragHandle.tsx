/**
 * WHAT   `DragHandle`: the grip button that moves a rule or group, by pointer OR by keyboard.
 * WHY    WCAG 2.1.1 says every pointer action needs a keyboard path. Putting both on the same
 *        button means there is one obvious control for "move this".
 * TOPIC  Accessible drag and drop: pointer events + arrow keys + live announcements + focus.
 * HOW    Pointer: `onPointerDown` starts the drag session (usePointerDrag).
 *        Keyboard: ArrowUp / ArrowDown call `moveBy`, which walks the drop slots in reading
 *        order (so a rule can enter and leave groups). Then we announce the new position and
 *        put focus back on this handle, which React may have re-created in another group.
 * TRADE-OFF  Arrow keys move immediately (no "pick up, then drop" mode). That is quicker,
 *        but each step is a separate undo step.
 * SAY IT "The same handle works with a mouse, a finger and the arrow keys, and says what it did."
 * SEE    apps/portal/src/features/segments/hooks/usePointerDrag.ts, packages/domain/src/segments/tree.ts (moveNodeBy)
 */
import { cn } from '@atlas/ui';
import { GripVertical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAnnouncer } from '@/shared/a11y/useAnnouncer.ts';
import { useBuilderActions } from '../hooks/useBuilder.ts';
import { focusLater } from '../hooks/useIssues.ts';
import { fromPathKey, useDrag } from '../hooks/usePointerDrag.ts';

export interface DragHandleProps {
  readonly nodeId: string;
  readonly pathKey: string;
  /** Short name read by screen readers, e.g. "rule 2: City". */
  readonly name: string;
  readonly helpId: string;
}

/**
 * The move handle of one rule or group.
 * @example <DragHandle nodeId={node.id} pathKey="1.0" name="rule 1: City" helpId={helpId} />
 */
export function DragHandle({ nodeId, pathKey, name, helpId }: DragHandleProps) {
  const { t } = useTranslation('segments');
  const actions = useBuilderActions();
  const announce = useAnnouncer();
  const { drag, startDrag } = useDrag();
  const dragging = drag?.nodeId === nodeId;

  return (
    <button
      type="button"
      data-handle-id={nodeId}
      aria-label={t('builder.dragHandle', { name })}
      aria-describedby={helpId}
      className={cn(
        'inline-flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted',
        dragging && 'cursor-grabbing bg-muted',
      )}
      onPointerDown={(event) => {
        startDrag(event, nodeId, pathKey);
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
        // PITFALL: without preventDefault the arrow key also scrolls the page.
        event.preventDefault();
        const next = actions.moveBy(fromPathKey(pathKey), event.key === 'ArrowUp' ? -1 : 1);
        if (!next) {
          announce(t('builder.cannotMove', { name }));
          return;
        }
        announce(t('builder.moved', { name, position: (next.at(-1) ?? 0) + 1, level: next.length }));
        focusLater(`[data-handle-id="${nodeId}"]`);
      }}
    >
      <GripVertical aria-hidden className="size-4" />
    </button>
  );
}
