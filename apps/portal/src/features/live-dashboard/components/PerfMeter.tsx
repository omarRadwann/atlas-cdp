/**
 * WHAT   The built-in performance meter: frames per second, long frames, widget renders per
 *        second, store updates per second, messages per second, events per store update,
 *        and the socket's gap / reconnect / resync counters.
 * WHY    It turns "batching helps" into numbers measured in this browser, right now. Flip
 *        naive mode at a high event rate and the meter shows the difference.
 * TOPIC  Measuring performance honestly (no invented numbers); polling a mutable source on an
 *        interval; `<dl>` for label/value pairs.
 * HOW    Every 500 ms the panel reads the meter (`createPerfMeter`: rAF frames + render
 *        counts), the store's counters (received, batches) and `realtime.getStats()`, and
 *        stores ONE reading in state. The panel's own renders are not counted (it does not
 *        call `useRenderCount`), so it does not disturb what it measures.
 * TRADE-OFF  Two readings per second smooth out spikes; a single 300 ms freeze shows up as one
 *        long frame and a lower FPS, not as a precise timeline. Use the browser's
 *        Performance panel for that level of detail.
 * SAY IT "A meter must read mutable counters on its own clock, or measuring changes the result."
 * SEE    apps/portal/src/shared/perf/perf-meter.ts, learn/performance/profiling
 */
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@atlas/ui';
import { Gauge } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRealtimeClient } from '@/shared/api/clients-context.ts';
import { getFormatters } from '../lib/format.ts';
import { useLiveRuntime } from '../runtime.ts';

/** How often the meter refreshes. */
export const METER_INTERVAL_MS = 500;

interface MeterView {
  readonly fps: number;
  readonly longFrames: number;
  readonly worstFrameMs: number;
  readonly rendersPerSecond: number;
  readonly updatesPerSecond: number;
  readonly messagesPerSecond: number;
  readonly eventsPerUpdate: number;
  readonly gaps: number;
  readonly reconnects: number;
  readonly invalid: number;
}

/**
 * The meter card.
 * @example <PerfMeter naive={naive} />
 */
export function PerfMeter({ naive }: { naive: boolean }) {
  const { t, i18n } = useTranslation('live-dashboard');
  const { store, meter } = useLiveRuntime();
  const realtime = useRealtimeClient();
  const [view, setView] = useState<MeterView | null>(null);

  useEffect(() => {
    const stop = meter.start();
    meter.read(); // start a fresh interval
    let lastReceived = store.getState().data.received;
    let lastBatches = store.getState().data.batches;
    const timer = setInterval(() => {
      const reading = meter.read();
      const data = store.getState().data;
      const perSecond = 1000 / reading.intervalMs;
      const received = data.received - lastReceived;
      const batches = data.batches - lastBatches;
      lastReceived = data.received;
      lastBatches = data.batches;
      const stats = realtime.getStats();
      setView({
        fps: reading.fps,
        longFrames: reading.longFrames,
        worstFrameMs: reading.worstFrameMs,
        rendersPerSecond: reading.rendersPerSecond,
        updatesPerSecond: Math.round(batches * perSecond),
        messagesPerSecond: Math.round(received * perSecond),
        eventsPerUpdate: batches > 0 ? received / batches : 0,
        gaps: stats.gaps,
        reconnects: stats.reconnects,
        invalid: data.invalid,
      });
    }, METER_INTERVAL_MS);
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [meter, store, realtime]);

  const f = getFormatters(i18n.language);
  const rows: [string, string][] = view
    ? [
        [t('meter.fps'), f.integer.format(view.fps)],
        [
          t('meter.longFrames'),
          `${f.integer.format(view.longFrames)} (${t('meter.worst', { ms: f.integer.format(view.worstFrameMs) })})`,
        ],
        [t('meter.renders'), f.integer.format(view.rendersPerSecond)],
        [t('meter.updates'), f.integer.format(view.updatesPerSecond)],
        [t('meter.messages'), f.integer.format(view.messagesPerSecond)],
        [t('meter.perUpdate'), f.decimal.format(view.eventsPerUpdate)],
        [t('meter.gaps'), f.integer.format(view.gaps)],
        [t('meter.reconnects'), f.integer.format(view.reconnects)],
        [t('meter.invalid'), f.integer.format(view.invalid)],
      ]
    : [];

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle as="h2" className="flex items-center gap-2 text-base">
            <Gauge className="size-4" aria-hidden />
            {t('meter.title')}
          </CardTitle>
          <CardDescription>{t('meter.description')}</CardDescription>
        </div>
        <Badge tone={naive ? 'warning' : 'success'}>{naive ? t('meter.modeNaive') : t('meter.modeBatched')}</Badge>
      </CardHeader>
      <CardContent>
        {view ? (
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
            {rows.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-end tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">{t('meter.starting')}</p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">{t('meter.note')}</p>
      </CardContent>
    </Card>
  );
}
