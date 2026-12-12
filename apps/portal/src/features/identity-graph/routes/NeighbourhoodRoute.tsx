/**
 * WHAT   The person neighbourhood page (`/identity/:customerId`): the graph around one
 *        customer, with search, depth, layout and renderer pickers, a details panel,
 *        expand, merge/split with confirmation, and undo/redo.
 * WHY    This is where a data steward answers "is this the same person?" and fixes wrong
 *        links. Everything else in the feature exists to make this page work.
 * TOPIC  Route as composer: URL state (depth, layout, renderer, selected node in search
 *        params), server state (TanStack Query), a Zustand working copy, a strategy-chosen
 *        layout, and a swappable renderer. Loading, empty and error states.
 * HOW    1. Read the URL: customer id, depth, layout, renderer, selected node.
 *        2. Fetch the neighbourhood; copy it into the store (a working copy with history).
 *        3. Derive the render graph and positions (memo + layout strategy).
 *        4. Render toolbar, the renderer stage, the details panel, legend and dialogs.
 *        Keyboard: Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) undo and redo outside text fields.
 * TRADE-OFF  The route holds a lot of wiring; each piece it composes is small and tested
 *        on its own (layouts, commands, store, renderers). A container hook could hide the
 *        wiring, but then the data flow would be harder to read in one place.
 * SAY IT "The route composes: URL state, server state, a local working copy and a swappable renderer."
 * SEE    apps/portal/src/features/identity-graph/README.md
 */
import { isPersonNode, MAX_NEIGHBOURHOOD_DEPTH, type IdentityNode } from '@atlas/domain/identity-graph';
import { Button, EmptyState, ErrorState, IconButton, Select, Skeleton, Spinner } from '@atlas/ui';
import { useQuery } from '@tanstack/react-query';
import { Expand, GitMerge, Redo2, RefreshCw, Split, Undo2, UserX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { useHasPermission } from '@/app/store/hooks.ts';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { neighbourhoodQuery } from '../api.ts';
import { DetailsPanel, type DetailsView } from '../components/DetailsPanel.tsx';
import { Legend } from '../components/Legend.tsx';
import { MergeDialog } from '../components/MergeDialog.tsx';
import { NodeSearch } from '../components/NodeSearch.tsx';
import { RendererStage } from '../components/RendererStage.tsx';
import { SegmentedControl } from '../components/SegmentedControl.tsx';
import { SplitDialog, type SplitCandidate } from '../components/SplitDialog.tsx';
import { useIdentityActions } from '../hooks/useIdentityActions.ts';
import { useLayoutPositions } from '../hooks/useLayoutPositions.ts';
import { isLayoutId } from '../layout/registry.ts';
import { LAYOUT_IDS, type LayoutId } from '../layout/types.ts';
import { fromIdentityGraph } from '../model/render-graph.ts';
import { isRendererId } from '../renderers/registry.ts';
import { RENDERER_IDS, type FocusRequest, type RendererId } from '../renderers/types.ts';
import { useExplorerStore } from '../store.ts';
import { dateTimeFormat } from '@/shared/lib/intl.ts';

const DEFAULT_DEPTH = 4;

/** Reads the depth from the URL and keeps it in the allowed range. */
function parseDepth(raw: string | null): number {
  const value = raw === null ? DEFAULT_DEPTH : Number.parseInt(raw, 10);
  return Number.isInteger(value) ? Math.min(MAX_NEIGHBOURHOOD_DEPTH, Math.max(1, value)) : DEFAULT_DEPTH;
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  );
}

/** The neighbourhood explorer page. @example <Component /> */
export function Component() {
  const { customerId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const { t, i18n } = useTranslation('identity-graph');
  const http = useHttpClient();
  const canWrite = useHasPermission('identity:write');
  const canSeePii = useHasPermission('pii:read');

  // 1. URL state (shareable, survives reload, back button works).
  const depth = parseDepth(params.get('depth'));
  const rawLayout = params.get('layout');
  const layoutId: LayoutId = isLayoutId(rawLayout) ? rawLayout : 'force';
  const rawRenderer = params.get('renderer');
  const rendererId: RendererId = isRendererId(rawRenderer) ? rawRenderer : 'react-flow';
  const selectedId = params.get('node');

  const setParam = useCallback(
    (key: string, value: string | null) => {
      // replace: selecting nodes should not fill the back button history.
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          if (value === null) next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  // 2. Server state, copied into the editable store.
  const query = useQuery(neighbourhoodQuery(http, customerId, depth));
  const load = useExplorerStore((state) => state.load);
  useEffect(() => {
    if (query.data) load(query.data);
  }, [query.data, load]);
  const source = useExplorerStore((state) => state.source);
  const graph = useExplorerStore((state) => state.doc.graph);
  const rootId = useExplorerStore((state) => state.rootId);
  const truncated = useExplorerStore((state) => state.truncated);
  const canUndo = useExplorerStore((state) => state.canUndo);
  const canRedo = useExplorerStore((state) => state.canRedo);
  const undoLabel = useExplorerStore((state) => state.undoLabel);
  const redoLabel = useExplorerStore((state) => state.redoLabel);
  const ready = query.data !== undefined && source === query.data;

  // 3. Derived data: never stored, always computed from the graph.
  const renderGraph = useMemo(() => fromIdentityGraph(graph), [graph]);
  const direction = i18n.dir();
  const positions = useLayoutPositions(
    renderGraph,
    layoutId,
    rootId,
    direction,
    rendererId === 'canvas' ? 'dots' : 'cards',
  );
  const nodeById = useMemo(() => new Map<string, IdentityNode>(graph.nodes.map((node) => [node.id, node])), [graph]);
  const selectedNode = selectedId === null ? undefined : nodeById.get(selectedId);

  const actions = useIdentityActions();
  const { undo, redo, expand: expandNode } = actions;
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const nonce = useRef(0);
  const [dialog, setDialog] = useState<'merge' | 'split' | null>(null);

  const select = useCallback((id: string | null) => setParam('node', id), [setParam]);
  const focusNode = useCallback(
    (id: string) => {
      select(id);
      nonce.current += 1;
      setFocusRequest({ id, nonce: nonce.current });
    },
    [select],
  );
  const expand = useCallback((id: string) => void expandNode(id), [expandNode]);

  // Undo / redo shortcuts, but never while the user types in a field.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || isTextField(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault();
        undo();
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [undo, redo]);

  const details = useMemo<DetailsView | null>(() => {
    if (!selectedNode) return null;
    const links = graph.edges
      .filter((edge) => edge.personId === selectedNode.id || edge.identifierId === selectedNode.id)
      .flatMap((edge) => {
        const other = nodeById.get(edge.personId === selectedNode.id ? edge.identifierId : edge.personId);
        if (!other) return [];
        return [
          {
            id: other.id,
            label: other.kind === 'person' ? other.name : other.value,
            type: other.kind === 'person' ? ('person' as const) : other.identifierType,
            confidence: edge.confidence,
            source: edge.source,
          },
        ];
      })
      .sort((a, b) => b.confidence - a.confidence);
    const dateFormat = dateTimeFormat(i18n.language, { dateStyle: 'medium' });
    const facts =
      selectedNode.kind === 'person'
        ? [
            { term: t('details.customerId'), value: selectedNode.customerId ?? t('details.noCustomer') },
            { term: t('details.nodeId'), value: selectedNode.id },
          ]
        : [
            { term: t('details.firstSeen'), value: dateFormat.format(new Date(selectedNode.firstSeenAt)) },
            { term: t('details.shared'), value: selectedNode.shared ? t('details.yes') : t('details.no') },
            { term: t('details.nodeId'), value: selectedNode.id },
          ];
    return {
      id: selectedNode.id,
      label: selectedNode.kind === 'person' ? selectedNode.name : selectedNode.value,
      type: selectedNode.kind === 'person' ? 'person' : selectedNode.identifierType,
      facts,
      links,
    };
  }, [selectedNode, graph.edges, nodeById, i18n.language, t]);

  const persons = useMemo(() => graph.nodes.filter(isPersonNode), [graph]);
  const selectedPerson = selectedNode?.kind === 'person' ? selectedNode : null;
  const splitCandidates = useMemo<SplitCandidate[]>(() => {
    if (!selectedPerson) return [];
    return graph.edges.flatMap((edge) => {
      const identifier = edge.personId === selectedPerson.id ? nodeById.get(edge.identifierId) : undefined;
      return identifier?.kind === 'identifier'
        ? [{ id: identifier.id, label: identifier.value, type: identifier.identifierType, confidence: edge.confidence }]
        : [];
    });
  }, [selectedPerson, graph.edges, nodeById]);

  // --- states ------------------------------------------------------------------------
  if (query.isError) {
    const error = toApiError(query.error);
    if (error.kind === 'http' && error.status === 404) {
      return (
        <EmptyState
          icon={<UserX />}
          title={error.code === 'merged' ? t('state.mergedTitle') : t('state.notFoundTitle')}
          description={error.message}
          action={
            <Button asChild variant="outline">
              <Link to="/identity">{t('state.pickAnother')}</Link>
            </Button>
          }
        />
      );
    }
    return (
      <ErrorState
        title={t('state.errorTitle')}
        description={error.kind === 'aborted' ? '' : error.message}
        retryLabel={t('actions.retry')}
        onRetry={() => void query.refetch()}
      />
    );
  }

  if (!ready) {
    return (
      <div className="grid gap-3" aria-busy="true">
        <Spinner label={t('state.loading')} />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-[62vh] min-h-96 w-full" />
      </div>
    );
  }

  const rootName = persons.find((person) => person.id === rootId)?.name ?? customerId;

  return (
    <div className="grid gap-3">
      <h2 className="text-lg font-medium">{t('neighbourhood.heading', { name: rootName, customerId })}</h2>

      <div role="toolbar" aria-label={t('toolbar.label')} className="flex flex-wrap items-center gap-2">
        <NodeSearch nodes={renderGraph.nodes} onChoose={focusNode} />
        <Select<string>
          aria-label={t('toolbar.depth')}
          className="w-32"
          value={String(depth)}
          onValueChange={(value) => setParam('depth', value)}
          options={Array.from({ length: MAX_NEIGHBOURHOOD_DEPTH }, (_, i) => ({
            value: String(i + 1),
            label: t('toolbar.depthValue', { count: i + 1 }),
          }))}
        />
        <SegmentedControl<LayoutId>
          label={t('toolbar.layout')}
          value={layoutId}
          onChange={(value) => setParam('layout', value)}
          options={LAYOUT_IDS.map((id) => ({ value: id, label: t(`layout.${id}`) }))}
        />
        <SegmentedControl<RendererId>
          label={t('toolbar.renderer')}
          value={rendererId}
          onChange={(value) => setParam('renderer', value)}
          options={RENDERER_IDS.map((id) => ({ value: id, label: t(`renderer.${id}`) }))}
        />
        <div className="flex items-center gap-1 sm:ms-auto">
          <IconButton
            label={undoLabel ? t('history.undoWhat', { label: undoLabel }) : t('history.undo')}
            icon={<Undo2 />}
            mirrorInRtl
            disabled={!canUndo || actions.busy}
            onClick={undo}
          />
          <IconButton
            label={redoLabel ? t('history.redoWhat', { label: redoLabel }) : t('history.redo')}
            icon={<Redo2 />}
            mirrorInRtl
            disabled={!canRedo || actions.busy}
            onClick={redo}
          />
          <IconButton
            label={t('toolbar.reload')}
            icon={<RefreshCw />}
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          />
        </div>
      </div>

      {truncated ? (
        <p role="status" className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          {t('neighbourhood.truncated', { count: graph.nodes.length })}
        </p>
      ) : null}
      {!canSeePii ? <p className="text-xs text-muted-foreground">{t('neighbourhood.masked')}</p> : null}

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <RendererStage
          // A new root remounts the renderer, so React Flow fits the new graph into view.
          key={`${rootId ?? ''}:${rendererId}`}
          rendererId={rendererId}
          graph={renderGraph}
          positions={positions}
          selectedId={selectedNode ? selectedNode.id : null}
          onSelect={select}
          onExpand={expand}
          focusRequest={focusRequest}
          label={t('neighbourhood.graphLabel', { name: rootName })}
        />
        <div className="rounded-lg border bg-surface">
          <DetailsPanel
            view={details}
            onFocusNode={focusNode}
            actions={
              selectedNode ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={actions.expandingId !== null}
                    onClick={() => expand(selectedNode.id)}
                  >
                    {actions.expandingId === selectedNode.id ? (
                      <Spinner label={t('actions.expanding')} />
                    ) : (
                      <Expand aria-hidden />
                    )}
                    {t('actions.expand')}
                  </Button>
                  {selectedPerson && canWrite ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={persons.length < 2 || actions.busy}
                        onClick={() => setDialog('merge')}
                      >
                        <GitMerge aria-hidden />
                        {t('actions.merge')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={splitCandidates.length === 0 || actions.busy}
                        onClick={() => setDialog('split')}
                      >
                        <Split aria-hidden />
                        {t('actions.split')}
                      </Button>
                    </>
                  ) : null}
                </>
              ) : null
            }
          />
          {selectedPerson && !canWrite ? (
            <p className="px-4 pb-4 text-xs text-muted-foreground">{t('details.readOnly')}</p>
          ) : null}
        </div>
      </div>

      <Legend />

      {selectedPerson ? (
        <>
          <MergeDialog
            open={dialog === 'merge'}
            onOpenChange={(open) => setDialog(open ? 'merge' : null)}
            person={selectedPerson}
            candidates={persons.filter((person) => person.id !== selectedPerson.id)}
            onConfirm={(mergeId) => {
              const other = persons.find((person) => person.id === mergeId);
              actions.merge(
                { keepId: selectedPerson.id, mergeId },
                t('history.merge', { merge: other?.name ?? mergeId, keep: selectedPerson.name }),
              );
              setDialog(null);
            }}
          />
          <SplitDialog
            open={dialog === 'split'}
            onOpenChange={(open) => setDialog(open ? 'split' : null)}
            person={selectedPerson}
            identifiers={splitCandidates}
            onConfirm={(ids) => {
              actions.split(
                { personId: selectedPerson.id, move: ids },
                t('history.split', { count: ids.length, name: selectedPerson.name }),
              );
              setDialog(null);
            }}
          />
        </>
      ) : null}
    </div>
  );
}
