/**
 * WHAT   The large-sample page (`/identity/sample`): thousands of nodes, laid out by d3-force
 *        in a Web Worker, drawn by the canvas renderer, or by React Flow for comparison.
 * WHY    It shows, in the reader's own browser, why a DOM graph stops scaling and what the
 *        canvas + worker design buys: the FPS and draw-time numbers are measured live.
 * TOPIC  Canvas vs DOM rendering; Web Workers; graph virtualization (viewport culling on the
 *        canvas, `onlyRenderVisibleElements` in React Flow); throttled state updates;
 *        feature flags (`identity-canvas`).
 * HOW    - Size, renderer and "virtualize" are URL params. The sample is one query.
 *        - `useForceLayout` streams positions from the worker; both renderers draw the same
 *          positions through the same `GraphRendererProps`.
 *        - The DOM renderer is capped at its `maxNodes` (the first N nodes) so the page stays usable.
 *        - Canvas draw stats arrive every frame but are copied into state at most twice a
 *          second (throttle), so measuring does not slow down what it measures.
 * TRADE-OFF  The comparison is fair only on the same machine and browser; we show numbers,
 *        not claims, for that reason.
 * SAY IT "Same data, same layout, two renderers: the numbers show why the canvas wins at 5,000 nodes."
 * SEE    apps/portal/src/features/identity-graph/renderers/canvas/CanvasRenderer.tsx, learn/performance/canvas-svg-dom
 */
import { Button, EmptyState, ErrorState, Label, Select, Skeleton, Spinner, Switch } from '@atlas/ui';
import { useQuery } from '@tanstack/react-query';
import { Flame, Pause, ToggleLeft } from 'lucide-react';
import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useFlag } from '@/app/store/hooks.ts';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { sampleQuery } from '../api.ts';
import { DetailsPanel, type DetailsView } from '../components/DetailsPanel.tsx';
import { Legend } from '../components/Legend.tsx';
import { NodeSearch } from '../components/NodeSearch.tsx';
import { PerfPanel } from '../components/PerfPanel.tsx';
import { RendererStage } from '../components/RendererStage.tsx';
import { SegmentedControl } from '../components/SegmentedControl.tsx';
import { useFps } from '@/shared/perf/useFps.ts';
import { useForceLayout } from '../hooks/useForceLayout.ts';
import { EMPTY_RENDER_GRAPH, fromSample } from '../model/render-graph.ts';
import { RENDERERS, isRendererId } from '../renderers/registry.ts';
import { RENDERER_IDS, type FocusRequest, type RendererId, type RendererStats } from '../renderers/types.ts';
import { numberFormat } from '@/shared/lib/intl.ts';

const SIZES = [500, 1000, 2000, 5000] as const;

function parseSize(raw: string | null): number {
  const value = Number(raw);
  return SIZES.find((size) => size === value) ?? 5000;
}

/** The large-sample page. @example <Component /> */
export function Component() {
  const enabled = useFlag('identity-canvas');
  const { t } = useTranslation('identity-graph');
  if (!enabled) {
    return <EmptyState icon={<ToggleLeft />} title={t('sample.flagOffTitle')} description={t('sample.flagOffHint')} />;
  }
  return <SamplePage />;
}

function SamplePage() {
  const { t, i18n } = useTranslation('identity-graph');
  const http = useHttpClient();
  const [params, setParams] = useSearchParams();
  const statsSwitchId = useId();
  const virtualizeSwitchId = useId();

  const size = parseSize(params.get('size'));
  const rawRenderer = params.get('renderer');
  const rendererId: RendererId = isRendererId(rawRenderer) ? rawRenderer : 'canvas';
  const virtualize = params.get('virtualize') === '1';
  const setParam = useCallback(
    (key: string, value: string | null) => {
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

  const query = useQuery(sampleQuery(http, size));
  const limit = RENDERERS[rendererId].maxNodes;
  const graph = useMemo(() => (query.data ? fromSample(query.data, limit) : EMPTY_RENDER_GRAPH), [query.data, limit]);
  const layout = useForceLayout(graph);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const nonce = useRef(0);
  const focusNode = useCallback((id: string) => {
    setSelectedId(id);
    nonce.current += 1;
    setFocusRequest({ id, nonce: nonce.current });
  }, []);

  const [showStats, setShowStats] = useState(true);
  const fps = useFps(showStats);
  const [stats, setStats] = useState<RendererStats | null>(null);
  const lastStats = useRef(0);
  const onStats = useCallback((next: RendererStats) => {
    // Throttle: the canvas reports every frame; React only needs a few updates per second.
    const now = performance.now();
    if (now - lastStats.current < 500) return;
    lastStats.current = now;
    setStats(next);
  }, []);

  const details = useMemo<DetailsView | null>(() => {
    const index = selectedId === null ? undefined : graph.indexOf.get(selectedId);
    const node = index === undefined ? undefined : graph.nodes[index];
    if (index === undefined || !node) return null;
    const links = graph.links
      .filter((link) => link.source === index || link.target === index)
      .flatMap((link) => {
        const other = graph.nodes[link.source === index ? link.target : link.source];
        return other ? [{ id: other.id, label: other.label, type: other.type, confidence: link.confidence }] : [];
      });
    return {
      id: node.id,
      label: node.label,
      type: node.type,
      facts: [{ term: t('details.nodeId'), value: node.id }],
      links,
    };
  }, [selectedId, graph, t]);

  if (query.isError) {
    const error = toApiError(query.error);
    return (
      <ErrorState
        title={t('state.errorTitle')}
        description={error.kind === 'aborted' ? '' : error.message}
        retryLabel={t('actions.retry')}
        onRetry={() => void query.refetch()}
      />
    );
  }

  const cut = query.data !== undefined && query.data.nodes.length > graph.nodes.length;
  const number = numberFormat(i18n.language);

  return (
    <div className="grid gap-3">
      <h2 className="text-lg font-medium">{t('sample.heading')}</h2>
      <p className="max-w-3xl text-sm text-muted-foreground">{t('sample.intro')}</p>

      <div role="toolbar" aria-label={t('toolbar.label')} className="flex flex-wrap items-center gap-2">
        <NodeSearch nodes={graph.nodes} onChoose={focusNode} />
        <Select<string>
          aria-label={t('sample.size')}
          className="w-36"
          value={String(size)}
          onValueChange={(value) => setParam('size', value)}
          options={SIZES.map((value) => ({ value: String(value), label: t('sample.sizeValue', { count: value }) }))}
        />
        <SegmentedControl<RendererId>
          label={t('toolbar.renderer')}
          value={rendererId}
          onChange={(value) => {
            setSelectedId(null);
            setParam('renderer', value);
          }}
          options={RENDERER_IDS.map((id) => ({ value: id, label: t(`renderer.${id}`) }))}
        />
        {rendererId === 'react-flow' ? (
          <div className="flex items-center gap-2">
            <Switch
              id={virtualizeSwitchId}
              checked={virtualize}
              onCheckedChange={(on) => setParam('virtualize', on ? '1' : null)}
            />
            <Label htmlFor={virtualizeSwitchId}>{t('sample.virtualize')}</Label>
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <Switch id={statsSwitchId} checked={showStats} onCheckedChange={setShowStats} />
          <Label htmlFor={statsSwitchId}>{t('sample.showStats')}</Label>
        </div>
        <div className="flex items-center gap-2 sm:ms-auto">
          {layout.status === 'running' ? (
            <Button size="sm" variant="outline" onClick={layout.stop}>
              <Pause aria-hidden />
              {t('sample.stop')}
            </Button>
          ) : (
            <Button size="sm" variant="outline" disabled={graph.nodes.length === 0} onClick={layout.reheat}>
              <Flame aria-hidden />
              {t('sample.reheat')}
            </Button>
          )}
        </div>
      </div>

      <p role="status" className="text-xs text-muted-foreground">
        {layout.status === 'error'
          ? t('sample.layoutError', { message: layout.error ?? '' })
          : t(`sample.status.${layout.status}`, { tick: layout.tick })}
        {cut
          ? ` ${t('sample.cut', { shown: number.format(graph.nodes.length), total: number.format(query.data.nodes.length) })}`
          : ''}
      </p>

      {query.isPending ? (
        <div className="grid gap-3" aria-busy="true">
          <Spinner label={t('state.loading')} />
          <Skeleton className="h-[62vh] min-h-96 w-full" />
        </div>
      ) : graph.nodes.length === 0 ? (
        <EmptyState title={t('sample.emptyTitle')} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="relative">
            <RendererStage
              key={rendererId}
              rendererId={rendererId}
              graph={graph}
              positions={layout.positions}
              selectedId={selectedId}
              onSelect={setSelectedId}
              focusRequest={focusRequest}
              label={t('sample.graphLabel', { count: graph.nodes.length })}
              virtualize={virtualize}
              onStats={onStats}
            />
            {showStats ? (
              <div className="pointer-events-none absolute start-2 top-2">
                <PerfPanel
                  fps={fps}
                  nodes={graph.nodes.length}
                  links={graph.links.length}
                  stats={rendererId === 'canvas' ? stats : null}
                  layoutMode={layout.mode}
                  layoutTick={layout.tick}
                />
              </div>
            ) : null}
          </div>
          <div className="rounded-lg border bg-surface">
            <DetailsPanel view={details} onFocusNode={focusNode} />
          </div>
        </div>
      )}

      <Legend />
    </div>
  );
}
