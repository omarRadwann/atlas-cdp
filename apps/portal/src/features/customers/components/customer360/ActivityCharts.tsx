/**
 * WHAT   Two small hand-written SVG charts for Customer 360: events per week (bars) and events
 *        per channel (a donut with a legend), plus purchase totals.
 * WHY    A chart library (ECharts) is ~1 MB and built for big, live data. Two tiny static charts
 *        are 60 lines of SVG, need no extra download and are easy to make accessible.
 * TOPIC  SVG charts by hand; `viewBox` scaling; accessible charts (role="img", titles, text
 *        alternative); design tokens in SVG (`fill-primary`).
 * HOW    - Bars: a 0..max linear scale mapped into the viewBox height; each bar has a `<title>`
 *          (tooltip on hover). The whole chart has `role="img"` and a sentence that sums it up.
 *        - Donut: each channel is one circle drawn with `stroke-dasharray` (its share of the ring)
 *          and rotated by `stroke-dashoffset` so the slices follow each other.
 *        - The legend is normal HTML, so it flips correctly in RTL and screen readers read it.
 * TRADE-OFF  Hand-written SVG has no zoom, animation or axes library. Fine for small summary
 *        charts; the live dashboard uses canvas (ECharts) where those matter.
 *        The time axis stays left-to-right in Arabic too: we keep the convention of the data,
 *        and say "oldest week first" in the text alternative.
 * SAY IT "Small static charts are a few lines of SVG; reach for a chart library when data is big or live."
 * SEE    apps/portal/src/features/customers/api.ts, learn/performance/canvas-svg-dom
 */
import { CHANNELS, type Channel } from '@atlas/domain';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { customerActivityQuery } from '../../api.ts';
import { formatters } from '../../lib/format.ts';

const CHANNEL_CLASS = {
  web: { stroke: 'stroke-primary', bg: 'bg-primary' },
  mobile: { stroke: 'stroke-success', bg: 'bg-success' },
  email: { stroke: 'stroke-warning', bg: 'bg-warning' },
  store: { stroke: 'stroke-danger', bg: 'bg-danger' },
} as const satisfies Record<Channel, { stroke: string; bg: string }>;

const BAR_W = 16;
const GAP = 4;
const HEIGHT = 80;

/** Bars for events per week, oldest week first. */
function WeeklyBars({ weekly, label }: { weekly: readonly number[]; label: string }) {
  const { t, i18n } = useTranslation('customers');
  const format = formatters(i18n.language);
  const max = Math.max(1, ...weekly);
  const width = weekly.length * (BAR_W + GAP);
  return (
    <svg viewBox={`0 0 ${String(width)} ${String(HEIGHT)}`} role="img" aria-label={label} className="h-24 w-full">
      {weekly.map((count, index) => {
        const h = (count / max) * (HEIGHT - 4);
        return (
          <rect
            key={index}
            x={index * (BAR_W + GAP)}
            y={HEIGHT - h}
            width={BAR_W}
            height={Math.max(h, 1)}
            rx={2}
            className={count > 0 ? 'fill-primary' : 'fill-muted'}
          >
            <title>
              {t('activity.barTitle', { weeksAgo: format.number(weekly.length - 1 - index), n: format.number(count) })}
            </title>
          </rect>
        );
      })}
    </svg>
  );
}

/** Donut of events per channel with an HTML legend. */
function ChannelDonut({ byChannel, total }: { byChannel: Record<Channel, number>; total: number }) {
  const { t, i18n } = useTranslation('customers');
  const format = formatters(i18n.language);
  const radius = 15.9155; // circumference = 100, so dash lengths read as percentages
  const shares = CHANNELS.map((channel) => (total > 0 ? (byChannel[channel] / total) * 100 : 0));
  // Each slice starts where the previous ones end. 25 = start at 12 o'clock.
  // WHY no running `let`: render must be pure; a prefix sum computed from data is safe to repeat.
  const slices = CHANNELS.map((channel, index) => ({
    channel,
    share: shares[index] ?? 0,
    offset: 25 - shares.slice(0, index).reduce((sum, share) => sum + share, 0),
  }));
  const summary = CHANNELS.map((c) => `${t(`channels.${c}`)} ${format.number(byChannel[c])}`).join(', ');

  return (
    <div className="flex items-center gap-4">
      <svg
        viewBox="0 0 42 42"
        role="img"
        aria-label={t('activity.channelsLabel', { summary })}
        className="size-24 shrink-0"
      >
        <circle cx="21" cy="21" r={radius} fill="none" strokeWidth="6" className="stroke-muted" />
        {slices.map((slice) =>
          slice.share > 0 ? (
            <circle
              key={slice.channel}
              cx="21"
              cy="21"
              r={radius}
              fill="none"
              strokeWidth="6"
              strokeDasharray={`${String(slice.share)} ${String(100 - slice.share)}`}
              strokeDashoffset={slice.offset}
              className={CHANNEL_CLASS[slice.channel].stroke}
            />
          ) : null,
        )}
      </svg>
      <ul className="grid gap-1 text-sm" aria-hidden>
        {CHANNELS.map((channel) => (
          <li key={channel} className="flex items-center gap-2">
            <span className={`size-2.5 rounded-full ${CHANNEL_CLASS[channel].bg}`} />
            <span>{t(`channels.${channel}`)}</span>
            <span className="ms-auto tabular-nums text-muted-foreground">{format.number(byChannel[channel])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The activity panel: weekly bars, channel donut and purchase totals.
 * @example <ActivityCharts customerId="cus_000042" />
 */
export function ActivityCharts({ customerId }: { customerId: string }) {
  const { t, i18n } = useTranslation('customers');
  const http = useHttpClient();
  const { data } = useSuspenseQuery(customerActivityQuery(http, customerId));
  const format = formatters(i18n.language);
  const peak = Math.max(0, ...data.weekly);

  const barsLabel = t('activity.weeklyLabel', {
    weeks: format.number(data.weekly.length),
    total: format.number(data.weekly.reduce((sum, n) => sum + n, 0)),
    peak: format.number(peak),
  });

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <figure className="grid gap-1">
        <figcaption className="text-sm font-medium">{t('activity.weeklyTitle')}</figcaption>
        <WeeklyBars weekly={data.weekly} label={barsLabel} />
        <p className="text-xs text-muted-foreground">
          {data.weekEndingAt ? t('activity.weekEnding', { date: format.date(data.weekEndingAt) }) : t('activity.none')}
        </p>
      </figure>
      <figure className="grid gap-2">
        <figcaption className="text-sm font-medium">{t('activity.channelsTitle')}</figcaption>
        <ChannelDonut byChannel={data.byChannel} total={data.eventCount} />
      </figure>
      <dl className="col-span-full grid grid-cols-3 gap-3 border-t pt-3">
        <div>
          <dt className="text-xs text-muted-foreground">{t('activity.events')}</dt>
          <dd className="font-semibold tabular-nums">{format.number(data.eventCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t('activity.purchases')}</dt>
          <dd className="font-semibold tabular-nums">{format.number(data.purchaseCount)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t('activity.spent')}</dt>
          <dd className="font-semibold tabular-nums">{format.money(data.purchaseTotal)}</dd>
        </div>
      </dl>
    </div>
  );
}
