/**
 * WHAT   Route module for `/live`: creates the dashboard runtime, starts the live pipeline
 *        and lays out the widgets.
 * WHY    The route is the composition root of the feature: it owns the long-lived objects
 *        (store, meter, socket subscription) and reads the URL. Widgets below only render.
 * TOPIC  React Router lazy route modules (`export function Component`); composition root;
 *        "create once" with a `useState` initializer; URL state passed down as props.
 * HOW    - `useState(createLiveRuntime)` makes ONE store and meter per mount (the initializer
 *          runs once; `useMemo` is only a hint React may drop).
 *        - `useLivePipeline(store, naive)` subscribes to the socket; `useHoldWhileHidden`
 *          pauses redraws in background tabs.
 *        - The runtime goes into context; range, metric and naive mode go down as props.
 *        - This module imports ECharts (through the chart components), so the chart library
 *          loads only when someone opens the dashboard.
 * TRADE-OFF  The route re-renders when the URL changes (range, metric, naive). That is rare
 *        and cheap; live updates never pass through it.
 * SAY IT "The route is the composition root: it creates long-lived objects once and wires them; widgets just render."
 * SEE    apps/portal/src/features/live-dashboard/index.ts, apps/portal/src/features/live-dashboard/README.md
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChannelBars } from '../components/ChannelBars.tsx';
import { ConnectionBanner } from '../components/ConnectionBanner.tsx';
import { ControlsBar } from '../components/ControlsBar.tsx';
import { EventFeed } from '../components/EventFeed.tsx';
import { HistoryChart } from '../components/HistoryChart.tsx';
import { KpiTiles } from '../components/KpiTiles.tsx';
import { LiveLineChart } from '../components/LiveLineChart.tsx';
import { PerfMeter } from '../components/PerfMeter.tsx';
import { TopCitiesTable } from '../components/TopCitiesTable.tsx';
import { useDashboardSearch } from '../hooks/useDashboardSearch.ts';
import { useHoldWhileHidden, useLivePipeline } from '../hooks/useLivePipeline.ts';
import { LiveRuntimeContext, createLiveRuntime } from '../runtime.ts';

/**
 * The live dashboard page.
 * @example { path: 'live', lazy: () => import('./routes/LiveDashboardRoute.tsx') }
 */
export function Component() {
  const { t } = useTranslation('live-dashboard');
  // WHY useState and not useMemo: the initializer runs exactly once per mount.
  const [runtime] = useState(createLiveRuntime);
  const { range, metric, naive, setRange, setMetric, setNaive } = useDashboardSearch();

  useLivePipeline(runtime.store, naive);
  useHoldWhileHidden(runtime.store);

  return (
    <LiveRuntimeContext value={runtime}>
      <section aria-labelledby="page-title" className="grid gap-4">
        <header className="grid gap-1">
          <h1 id="page-title" className="text-2xl font-semibold">
            {t('title')}
          </h1>
          <p className="text-sm text-muted-foreground">{t('description')}</p>
        </header>
        <ConnectionBanner />
        <ControlsBar range={range} onRangeChange={setRange} naive={naive} onNaiveChange={setNaive} />
        <KpiTiles range={range} naive={naive} />
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <LiveLineChart />
          </div>
          <ChannelBars naive={naive} />
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <EventFeed naive={naive} className="lg:col-span-2" />
          <PerfMeter naive={naive} />
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <HistoryChart range={range} metric={metric} onMetricChange={setMetric} />
          <TopCitiesTable range={range} naive={naive} />
        </div>
      </section>
    </LiveRuntimeContext>
  );
}
