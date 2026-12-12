/**
 * WHAT   `SegmentBuilder`: the whole rule editor: toolbar (undo/redo), the recursive rule tree,
 *        the live audience estimate and the summary/JSON panel.
 * WHY    The editor page and the wizard's "rules" step both need exactly this; one component
 *        serves both, reading whichever builder store its parent provides.
 * TOPIC  Composition of providers (announcer, issues, drag); keyboard shortcuts; derived state.
 * HOW    The root tree is selected from the store; issues are derived from it with useMemo
 *        and shared by context. Drag and drop is wired to `actions.move`. Ctrl/Cmd+Z and
 *        Ctrl+Shift+Z / Ctrl+Y undo and redo, except inside text inputs (they have their own undo).
 * TRADE-OFF  Shortcuts are scoped to the builder (onKeyDown on its container), not global, so
 *        they cannot fight with other pages; the cost is that focus must be inside the builder.
 * SAY IT "The page composes small providers; each row reads only what it needs."
 * SEE    apps/portal/src/features/segments/components/RuleGroupEditor.tsx, apps/portal/src/features/segments/store.ts
 */
import { validateSegment, type SegmentGroup } from '@atlas/domain/segments';
import { Button, Kbd } from '@atlas/ui';
import { Redo2, Undo2 } from 'lucide-react';
import { useCallback, useId, useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useAnnouncer } from '@/shared/a11y/useAnnouncer.ts';
import { useAudienceEstimate } from '../hooks/useAudienceEstimate.ts';
import { useBuilder, useBuilderActions } from '../hooks/useBuilder.ts';
import { useFieldCatalog } from '../hooks/useFieldCatalog.ts';
import { IssuesContext, useTreeIssues } from '../hooks/useIssues.ts';
import { DragContext, usePointerDrag } from '../hooks/usePointerDrag.ts';
import { AudienceEstimate } from './AudienceEstimate.tsx';
import { LiveAnnouncer } from '@/shared/a11y/LiveAnnouncer.tsx';
import { RuleGroupEditor } from './RuleGroupEditor.tsx';
import { SegmentSummaryPanel } from './SegmentSummaryPanel.tsx';

export interface SegmentBuilderProps {
  /** When set, the estimate is stored as this segment's size on the server. */
  readonly segmentId?: string | null;
}

/**
 * The full segment builder. Must be inside `<BuilderContext value={store}>`.
 * @example <BuilderContext value={store}><SegmentBuilder segmentId="seg_1" /></BuilderContext>
 */
export function SegmentBuilder({ segmentId = null }: SegmentBuilderProps) {
  return (
    <LiveAnnouncer>
      <BuilderBody segmentId={segmentId} />
    </LiveAnnouncer>
  );
}

function BuilderBody({ segmentId }: { segmentId: string | null }) {
  const { t } = useTranslation('segments');
  const root = useBuilder((s) => s.root);
  const canUndo = useBuilder((s) => s.canUndo);
  const canRedo = useBuilder((s) => s.canRedo);
  const lastLabel = useBuilder((s) => s.lastLabel);
  const actions = useBuilderActions();
  const announce = useAnnouncer();
  const fields = useFieldCatalog();
  const { issues, byId } = useTreeIssues(root, fields);
  const valid = issues.length === 0;
  // The estimate checks validity on its own debounced tree (see useAudienceEstimate).
  const isValid = useCallback((tree: SegmentGroup) => validateSegment(tree, { fields }).length === 0, [fields]);
  const estimate = useAudienceEstimate(root, { isValid, segmentId });
  const helpId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // PITFALL: undo/redo can unmount the focused row (e.g. undoing a move). Focus then falls to
  // <body>, the next Ctrl+Z never reaches this wrapper, and screen-reader users lose their place.
  // So, after the change renders, put focus on the Rules heading if it was lost.
  const keepFocus = () => {
    setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body) headingRef.current?.focus();
    }, 0);
  };

  const onDrop = useCallback(
    (from: readonly number[], toParent: readonly number[], index: number) => {
      actions.move(from, toParent, index);
    },
    [actions],
  );
  const dragApi = usePointerDrag(onDrop);

  const undo = () => {
    actions.undo();
    announce(t('builder.undone'));
    keepFocus();
  };
  const redo = () => {
    actions.redo();
    announce(t('builder.redone'));
    keepFocus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement;
    // Text boxes keep their own native undo.
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      if (canUndo) undo();
    } else if ((key === 'z' && event.shiftKey) || key === 'y') {
      event.preventDefault();
      if (canRedo) redo();
    }
  };

  return (
    // The shortcuts listen on this wrapper; the buttons below are the visible way to do the same.
    // eslint-disable-next-line jsx-a11y-x/no-static-element-interactions -- keyboard shortcuts only; every action also has a button
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]" onKeyDown={onKeyDown}>
      <section aria-labelledby={`${helpId}-heading`} className="grid content-start gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={`${helpId}-heading`} ref={headingRef} tabIndex={-1} className="text-lg font-semibold outline-none">
            {t('builder.heading')}
          </h2>
          {valid ? null : (
            <span className="text-xs text-danger" data-testid="issue-count">
              {t('builder.issues', { count: issues.length })}
            </span>
          )}
          <span className="ms-auto flex gap-1">
            <Button
              variant="outline"
              size="sm"
              disabled={!canUndo}
              title={lastLabel ? t('builder.undoLabel', { label: lastLabel }) : undefined}
              onClick={undo}
            >
              <Undo2 aria-hidden className="rtl:-scale-x-100" />
              {t('builder.undo')}
            </Button>
            <Button variant="outline" size="sm" disabled={!canRedo} onClick={redo}>
              <Redo2 aria-hidden className="rtl:-scale-x-100" />
              {t('builder.redo')}
            </Button>
          </span>
        </div>
        <p className="text-sm text-muted-foreground">{t('builder.rootHint')}</p>
        <p id={helpId} className="sr-only">
          {t('builder.dragHelp')}
        </p>
        <IssuesContext value={byId}>
          <DragContext value={dragApi}>
            <ul className="grid">
              <RuleGroupEditor group={root} pathKey="" parentKey="" index={0} helpId={helpId} />
            </ul>
          </DragContext>
        </IssuesContext>
        <p className="text-xs text-muted-foreground">
          <Kbd>Ctrl</Kbd>+<Kbd>Z</Kbd> / <Kbd>Ctrl</Kbd>+<Kbd>Shift</Kbd>+<Kbd>Z</Kbd> · {t('builder.shortcuts')}
        </p>
      </section>
      {/* Named, so it differs from the shell's complementary landmark (axe landmark-unique). */}
      <aside aria-label={t('summary.tabSummary')} className="grid content-start gap-4">
        <AudienceEstimate result={estimate} valid={valid} />
        <SegmentSummaryPanel root={root} fields={fields} />
      </aside>
    </div>
  );
}
