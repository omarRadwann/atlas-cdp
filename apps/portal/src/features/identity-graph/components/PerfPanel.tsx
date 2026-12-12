/**
 * WHAT   `PerfPanel`: live numbers for the renderer comparison: FPS, nodes, links, what the
 *        canvas drew last frame, how long that took, and where the layout runs.
 * WHY    The point of the sample page is to SEE why the DOM renderer does not scale. Numbers
 *        measured in the reader's own browser are honest; numbers in a README are not.
 * TOPIC  Measuring performance (rAF FPS, performance.now draw time); `aria-live="off"` for
 *        fast-changing numbers; `Intl.NumberFormat`.
 * HOW    The page passes values in; FPS comes from `useFps`. Nothing here is invented: every
 *        value is counted or timed at run time. Missing values show a dash. While the tab is
 *        hidden, FPS says "paused, tab hidden" instead of a number (rAF is paused there).
 * TRADE-OFF  A panel that updates once a second costs a render per second; turning it off
 *        removes even that.
 * SAY IT "Show live, measured numbers, so the trade-off is visible, not claimed."
 * SEE    apps/portal/src/shared/perf/useFps.ts
 */
import { useTranslation } from 'react-i18next';
import type { RendererStats } from '../renderers/types.ts';
import { numberFormat } from '@/shared/lib/intl.ts';
import type { FpsValue } from '@/shared/perf/useFps.ts';

export interface PerfPanelProps {
  /** From `useFps`: a number, `'hidden'` (tab in the background) or null. */
  readonly fps: FpsValue;
  readonly nodes: number;
  readonly links: number;
  readonly stats: RendererStats | null;
  readonly layoutMode: 'worker' | 'main-thread' | null;
  readonly layoutTick: number;
}

/**
 * The live performance read-out.
 * @example <PerfPanel fps={58} nodes={5000} links={4900} stats={stats} layoutMode="worker" layoutTick={120} />
 */
export function PerfPanel({ fps, nodes, links, stats, layoutMode, layoutTick }: PerfPanelProps) {
  const { t, i18n } = useTranslation('identity-graph');
  const number = numberFormat(i18n.language, { maximumFractionDigits: 1 });
  const show = (value: number | null | undefined) =>
    value === null || value === undefined ? '–' : number.format(value);
  const rows = [
    // WHY not a number when hidden: the browser pauses rAF in background tabs, so any count
    // there says nothing about the app. Saying "paused" is the honest reading.
    { term: t('perf.fps'), value: fps === 'hidden' ? t('perf.fpsHidden') : show(fps) },
    { term: t('perf.nodes'), value: show(nodes) },
    { term: t('perf.links'), value: show(links) },
    { term: t('perf.drawn'), value: stats ? `${show(stats.nodesDrawn)} / ${show(stats.linksDrawn)}` : '–' },
    { term: t('perf.drawMs'), value: show(stats?.drawMs) },
    { term: t('perf.layout'), value: layoutMode ? t(`perf.mode.${layoutMode}`) : '–' },
    { term: t('perf.tick'), value: show(layoutTick) },
  ];
  return (
    // WHY aria-live off: numbers that change every second would flood a screen reader.
    <section
      aria-label={t('perf.title')}
      aria-live="off"
      className="rounded-md border bg-surface p-2 text-xs shadow-sm"
    >
      <dl className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5">
        {rows.map((row) => (
          <div key={row.term} className="contents">
            <dt className="text-muted-foreground">{row.term}</dt>
            <dd className="text-end font-mono tabular-nums">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
