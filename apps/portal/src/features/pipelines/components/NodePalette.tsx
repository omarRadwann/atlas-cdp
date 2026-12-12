/**
 * WHAT   The node palette: every kind from the catalogue, grouped into sources, transforms and
 *        destinations. Drag an item onto the canvas, or press it (Enter/Space) to add it.
 * WHY    Drag and drop is natural with a mouse but impossible with a keyboard or a screen reader.
 *        Each item is a real `<button>` that ALSO supports dragging, so both paths exist.
 * TOPIC  React Flow: drag and drop from outside the canvas (HTML5 `dataTransfer`); registry-driven
 *        UI; accessible alternatives to pointer gestures (WCAG 2.5.7 "Dragging movements").
 * HOW    `onDragStart` stores the kind under a custom MIME type; the canvas reads it on drop.
 *        A click calls `onAdd(kind)`, and the editor places the node in the middle of the view.
 *        The list is built from `NODE_KIND_SPECS`, so a new kind shows up with no change here.
 * TRADE-OFF  Native HTML5 drag and drop has no touch support on some mobile browsers; the
 *        button path covers that. A pointer-event drag library would add touch, and weight.
 * SAY IT "Every drag has a click or keyboard alternative; the palette items are buttons that can also be dragged."
 * SEE    apps/portal/src/features/pipelines/components/PipelineCanvas.tsx (onDrop)
 */
import { NODE_CATEGORIES, NODE_KIND_SPECS, type NodeKind } from '@atlas/domain/pipelines';
import { Plus } from 'lucide-react';
import type { DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { KIND_ICONS } from '../registry/presentation.ts';
import { NODE_KIND_MIME } from '../model/flow-types.ts';

/**
 * The palette. `onAdd` is the keyboard/click path.
 * @example <NodePalette onAdd={(kind) => addAtViewportCentre(kind)} />
 */
export function NodePalette({ onAdd }: { onAdd: (kind: NodeKind) => void }) {
  const { t } = useTranslation('pipelines');

  const onDragStart = (event: DragEvent, kind: NodeKind) => {
    event.dataTransfer.setData(NODE_KIND_MIME, kind);
    event.dataTransfer.effectAllowed = 'copy';
  };

  return (
    <section aria-label={t('palette.label')} className="grid content-start gap-4 overflow-y-auto p-3">
      <p className="text-xs text-muted-foreground">{t('palette.hint')}</p>
      {NODE_CATEGORIES.map((category) => (
        <section key={category} aria-labelledby={`palette-${category}`} className="grid gap-1.5">
          <h2
            id={`palette-${category}`}
            className="text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            {t(`categories.${category}`)}
          </h2>
          <ul className="grid gap-1">
            {NODE_KIND_SPECS.filter((spec) => spec.category === category).map((spec) => {
              const Icon = KIND_ICONS[spec.kind];
              return (
                <li key={spec.kind}>
                  <button
                    type="button"
                    draggable
                    onDragStart={(event) => {
                      onDragStart(event, spec.kind);
                    }}
                    onClick={() => {
                      onAdd(spec.kind);
                    }}
                    title={t(`kinds.${spec.kind}.description`)}
                    aria-label={t('palette.add', { name: t(`kinds.${spec.kind}.name`) })}
                    className="group flex w-full cursor-grab items-center gap-2 rounded-md border bg-surface px-2 py-1.5 text-start text-sm hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:cursor-grabbing"
                  >
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{t(`kinds.${spec.kind}.name`)}</span>
                    <Plus
                      className="size-3.5 shrink-0 opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60"
                      aria-hidden
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </section>
  );
}
