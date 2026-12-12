/**
 * WHAT   Top cities: events, purchases and revenue for the chosen range (server summary),
 *        plus a "live" column counted from the socket in this session.
 * WHY    Shows the two sources side by side and teaches that they answer different
 *        questions: the summary is the server's truth for the range; the live column is
 *        what this browser has seen since it opened the page.
 * TOPIC  Accessible data tables (caption, `scope`); server state + stream state in one view;
 *        loading, empty and error states; `Intl` currency formatting.
 * HOW    `useQuery(summaryQuery)` shares its cache with the KPI tiles (same key, one request).
 *        Live counts come from `useLiveValue(store, selectCityCounts, 1000)`.
 *        Numbers are aligned to the end edge (`text-end`), which flips correctly in RTL.
 * TRADE-OFF  A plain `<table>` is enough for 8 rows. The design system's virtualized
 *        DataTable would add sorting and selection we do not need here.
 * SAY IT "Same query key in two components means one request and one cache entry."
 * SEE    apps/portal/src/features/live-dashboard/api.ts, packages/mock-server/src/live-dashboard/handlers.ts
 */
import type { MetricsRange } from '@atlas/domain/live-dashboard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, ErrorState, Skeleton } from '@atlas/ui';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { summaryQuery } from '../api.ts';
import { useRenderCount } from '../hooks/useLivePipeline.ts';
import { useLiveValue } from '../hooks/useLiveValue.ts';
import { getFormatters } from '../lib/format.ts';
import { useLiveRuntime } from '../runtime.ts';
import { selectCityCounts } from '../selectors.ts';

/**
 * The top-cities table.
 * @example <TopCitiesTable range="24h" naive={false} />
 */
export function TopCitiesTable({ range, naive }: { range: MetricsRange; naive: boolean }) {
  const { t, i18n } = useTranslation('live-dashboard');
  const http = useHttpClient();
  const { store, meter } = useLiveRuntime();
  const summary = useQuery(summaryQuery(http, range));
  const liveCounts = useLiveValue(store, selectCityCounts, naive ? 0 : 1000);
  useRenderCount(meter, 'cities');
  const f = getFormatters(i18n.language);

  let body;
  if (summary.isPending) {
    body = (
      <div className="grid gap-2" aria-busy="true">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-6 w-full" />
        ))}
        <span className="sr-only">{t('states.loading')}</span>
      </div>
    );
  } else if (summary.isError) {
    body = (
      <ErrorState
        title={t('states.summaryError')}
        description={summary.error.message}
        retryLabel={t('states.retry')}
        onRetry={() => void summary.refetch()}
      />
    );
  } else if (summary.data.topCities.length === 0) {
    body = <EmptyState title={t('cities.empty')} />;
  } else {
    body = (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">{t('cities.caption', { range: t(`range.${range}`) })}</caption>
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="py-2 text-start font-medium">
                {t('cities.city')}
              </th>
              <th scope="col" className="py-2 text-end font-medium">
                {t('cities.events')}
              </th>
              <th scope="col" className="py-2 text-end font-medium">
                {t('cities.purchases')}
              </th>
              <th scope="col" className="py-2 text-end font-medium">
                {t('cities.revenue')}
              </th>
              <th scope="col" className="py-2 text-end font-medium">
                {t('cities.live')}
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.data.topCities.map((city) => (
              <tr key={city.city} className="border-b last:border-0">
                <th scope="row" className="py-2 text-start font-medium">
                  {city.city} <span className="text-xs text-muted-foreground">{city.country}</span>
                </th>
                <td className="py-2 text-end tabular-nums">{f.integer.format(city.events)}</td>
                <td className="py-2 text-end tabular-nums">{f.integer.format(city.purchases)}</td>
                <td className="py-2 text-end tabular-nums">{f.currency(city.revenue, city.currency)}</td>
                <td className="py-2 text-end tabular-nums">{f.integer.format(liveCounts[city.city] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle as="h2" className="text-base">
          {t('cities.title')}
        </CardTitle>
        <CardDescription>{t('cities.description')}</CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
