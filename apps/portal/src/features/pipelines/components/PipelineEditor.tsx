/**
 * WHAT   The pipeline editor screen: toolbar, palette, canvas, side panel (selection, problems,
 *        run) and the conflict dialog, wired together.
 * WHY    One place composes the hooks that have side effects (autosave, run subscription,
 *        shortcuts, validation) and hands plain callbacks to the views.
 * TOPIC  Container vs view components; `ReactFlowProvider` (lets components outside <ReactFlow>
 *        use `useReactFlow`); derived state shared by context; `aria-live` announcements.
 * HOW    - `ReactFlowProvider` wraps everything, so the toolbar and panels can call `fitView`
 *          and `screenToFlowPosition`, not just the canvas.
 *        - Validation is computed once here and provided with `ValidationContext`.
 *        - "Add from palette" by keyboard places the node at the centre of the visible canvas.
 * TRADE-OFF  This component knows about many hooks; the views below it know none of them
 *        (props in, events out). That is the usual cost of a container.
 * SAY IT "The container owns side effects and composes hooks; the views stay dumb and easy to test."
 * SEE    apps/portal/src/features/pipelines/components/PipelineCanvas.tsx, apps/portal/src/features/pipelines/store.ts
 */
import type { LayoutStrategy, NodeKind } from '@atlas/domain/pipelines';
import { isNodeKind } from '@atlas/domain/pipelines';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@atlas/ui';
import { ReactFlowProvider, useReactFlow } from '@xyflow/react';
import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppDispatch, useFlag } from '@/app/store/hooks.ts';
import { addToast } from '@/app/store/notifications-slice.ts';
import { LiveAnnouncer } from '@/shared/a11y/LiveAnnouncer.tsx';
import { useAnnouncer } from '@/shared/a11y/useAnnouncer.ts';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { simulateTeammateEdit } from '../api.ts';
import { describeRejection } from '../model/connection.ts';
import { FIT_VIEW_PADDING } from '../model/fit-view.ts';
import { useAutosave } from '../hooks/useAutosave.ts';
import { useEditorShortcuts } from '../hooks/useEditorShortcuts.ts';
import { useImportExport } from '../hooks/useImportExport.ts';
import { usePipelineRun } from '../hooks/usePipelineRun.ts';
import { useValidationResult, ValidationContext } from '../hooks/useValidation.ts';
import { useEditorActions, useEditorStore, useEditorStoreApi } from '../store.ts';
import { ConfigPanel } from './ConfigPanel.tsx';
import { ConflictDialog } from './ConflictDialog.tsx';
import { EditorToolbar } from './EditorToolbar.tsx';
import { NodePalette } from './NodePalette.tsx';
import { PipelineCanvas } from './PipelineCanvas.tsx';
import { RunPanel } from './RunPanel.tsx';
import { ValidationPanel } from './ValidationPanel.tsx';

function EditorBody() {
  const { t } = useTranslation('pipelines');
  const dispatch = useAppDispatch();
  const http = useHttpClient();
  const store = useEditorStoreApi();
  const actions = useEditorActions();
  const readOnly = useEditorStore((s) => s.readOnly);
  const pipelineId = useEditorStore((s) => s.pipelineId);
  const lastRejection = useEditorStore((s) => s.lastRejection);
  const { screenToFlowPosition, fitView } = useReactFlow();
  const runFlag = useFlag('pipeline-run');
  const validation = useValidationResult();
  const { status, saveNow } = useAutosave();
  const { start, starting } = usePipelineRun(saveNow);
  const { exportFile, importFile } = useImportExport();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const announce = useAnnouncer();
  const rejection = lastRejection ? describeRejection(lastRejection, (type) => t(`ports.${type}`)) : null;
  const rejectionText = rejection ? t('connection.refused', { reason: t(rejection.key, { ...rejection.values }) }) : '';

  const onCopied = useCallback(
    (count: number) => {
      if (count > 0) announce(t('announce.copied', { count }));
    },
    [announce, t],
  );
  const onPasted = useCallback(
    (count: number) => {
      if (count > 0) announce(t('announce.pasted', { count }));
    },
    [announce, t],
  );
  useEditorShortcuts(rootRef, store, { onCopied, onPasted });

  const addKind = useCallback(
    (kind: NodeKind, position?: { x: number; y: number }) => {
      let at = position;
      if (!at) {
        // Keyboard path: the middle of the visible canvas, converted to flow coordinates.
        const rect = canvasRef.current?.getBoundingClientRect();
        at = rect
          ? screenToFlowPosition(
              { x: rect.left + rect.width / 2 - 112, y: rect.top + rect.height / 2 - 48 },
              { snapToGrid: true },
            )
          : { x: 0, y: 0 };
        // Cascade: if earlier nodes sit on that spot, step down-right so new nodes never hide old ones.
        const taken = new Set(store.getState().nodes.map((n) => `${String(n.position.x)},${String(n.position.y)}`));
        let step = 0;
        while (taken.has(`${String(at.x + step * 32)},${String(at.y + step * 32)}`)) step += 1;
        at = { x: at.x + step * 32, y: at.y + step * 32 };
      }
      actions.addNode(kind, t(`kinds.${kind}.name`), at);
      announce(t('announce.added', { name: t(`kinds.${kind}.name`) }));
    },
    [actions, announce, screenToFlowPosition, store, t],
  );

  const onLayout = (strategy: LayoutStrategy) => {
    actions.applyLayout(strategy);
    // React Flow 13 queues fitView until the next nodes update is applied, so we call it right away.
    // PITFALL: wrapping it in requestAnimationFrame (as older examples do) queues it AFTER that update,
    // so it waits for the NEXT change and the view seems not to fit at all.
    void fitView({ padding: FIT_VIEW_PADDING, duration: 300 });
  };

  const onImport = (file: File) => {
    // Queue the fit BEFORE the import: the queued fitView runs on the next nodes update, which is
    // the imported graph. (If the file is rejected, it runs on the next edit instead; harmless.)
    void fitView({ padding: FIT_VIEW_PADDING });
    void importFile(file).then((problems) => {
      if (problems.length === 0) {
        announce(t('announce.imported'));
      } else {
        dispatch(
          addToast({
            title: t('import.failed'),
            description: problems.map((problem) => t(`import.problems.${problem.code}`)).join(' '),
            tone: 'error',
          }),
        );
      }
    });
  };

  const onSimulateEdit = () => {
    simulateTeammateEdit(http, pipelineId).then(
      () => {
        dispatch(addToast({ title: t('conflict.simulated'), tone: 'info' }));
      },
      (error: unknown) => {
        const apiError = toApiError(error);
        if (apiError.kind !== 'aborted') dispatch(addToast({ title: apiError.message, tone: 'error' }));
      },
    );
  };

  return (
    <ValidationContext value={validation}>
      <div
        ref={rootRef}
        className="grid h-[calc(100dvh-9rem)] min-h-[520px] grid-rows-[auto_1fr] overflow-hidden rounded-lg border bg-background"
      >
        <EditorToolbar
          status={status}
          onSave={() => void saveNow()}
          onRun={() => void start()}
          running={starting}
          runEnabled={runFlag}
          onLayout={onLayout}
          onExport={exportFile}
          onImport={onImport}
          onCopy={() => {
            onCopied(actions.copySelection());
          }}
          onPaste={() => {
            onPasted(actions.paste());
          }}
          onSimulateEdit={onSimulateEdit}
        />
        <div className="grid min-h-0 grid-cols-1 md:grid-cols-[13rem_1fr_20rem]">
          {readOnly ? (
            <div className="hidden md:block md:border-e" />
          ) : (
            <div className="hidden min-h-0 border-e md:grid">
              <NodePalette onAdd={(kind) => addKind(kind)} />
            </div>
          )}
          <div ref={canvasRef} className="relative min-h-[360px]">
            <PipelineCanvas
              onDropKind={(kind, position) => {
                if (isNodeKind(kind)) addKind(kind, position);
              }}
            />
            {lastRejection ? (
              <div
                role="alert"
                className="absolute inset-x-0 top-2 mx-auto w-fit max-w-[90%] rounded-md border border-danger bg-danger-soft px-3 py-1.5 text-sm text-danger shadow-sm"
              >
                {rejectionText}
                <button type="button" className="ms-2 underline" onClick={actions.clearRejection}>
                  {t('connection.dismiss')}
                </button>
              </div>
            ) : null}
          </div>
          <aside
            aria-label={t('panel.label')}
            className="min-h-0 overflow-y-auto border-t p-3 md:border-t-0 md:border-s"
          >
            <Tabs defaultValue="selection">
              <TabsList className="mb-3 w-full">
                <TabsTrigger value="selection">{t('panel.selection')}</TabsTrigger>
                <TabsTrigger value="problems">
                  {t('panel.problems')}
                  {validation.issues.length > 0 ? ` (${String(validation.issues.length)})` : ''}
                </TabsTrigger>
                <TabsTrigger value="run">{t('panel.run')}</TabsTrigger>
              </TabsList>
              <TabsContent value="selection">
                <ConfigPanel />
              </TabsContent>
              <TabsContent value="problems">
                <ValidationPanel />
              </TabsContent>
              <TabsContent value="run">
                <RunPanel />
              </TabsContent>
            </Tabs>
          </aside>
        </div>
        <ConflictDialog saveNow={saveNow} />
      </div>
    </ValidationContext>
  );
}

/**
 * The full editor. Render it inside `EditorStoreProvider`.
 * @example
 * <EditorStoreProvider key={pipeline.id} pipeline={pipeline} readOnly={false}><PipelineEditor /></EditorStoreProvider>
 */
export function PipelineEditor() {
  return (
    <ReactFlowProvider>
      {/* WHY the shared announcer: copying the same nodes twice must be announced twice, and a
          plain state string would not change the second time. */}
      <LiveAnnouncer>
        <EditorBody />
      </LiveAnnouncer>
    </ReactFlowProvider>
  );
}
