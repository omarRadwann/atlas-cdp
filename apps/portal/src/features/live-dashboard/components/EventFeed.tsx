/**
 * WHAT   The live event feed: newest first, virtualized, with pause/resume and an
 *        "N new events" pill while paused.
 * WHY    A feed that moves under the reader's cursor cannot be read. Pausing must freeze
 *        the list but not lose events, and the reader must see how much they missed.
 * TOPIC  Virtualization with TanStack Virtual; freezing a view of a moving source; keyboard
 *        and screen-reader access for a fast list.
 * HOW    - `useLiveValue(store, selectFeed, 200)` gives a newest-first copy of the ring buffer,
 *          at most 5 times a second (every message in naive mode).
 *        - Pause stores a frozen copy plus the `received` count at that moment. While paused
 *          the pill shows `received - receivedAtPause`. Scrolling down also pauses (the
 *          reader is clearly reading). The pill and the button resume and scroll to the top.
 *        - Only the visible rows (plus a few) are in the DOM: 1,000 events cost ~20 nodes.
 *        - The list is NOT an `aria-live` region: at 500 events/s a screen reader would talk
 *          non-stop. The pill count is announced politely instead.
 * TRADE-OFF  Fixed row height (44 px) keeps the virtualizer simple and exact. Variable heights
 *        need `measureElement` and cause small scroll jumps.
 * SAY IT "Virtualize long lists, freeze a copy on pause, and count what arrived meanwhile."
 * SEE    apps/portal/src/features/live-dashboard/selectors.ts, learn/performance/virtualization
 */
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@atlas/ui';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Inbox, Pause, Play } from 'lucide-react';
import { useRef, useState, type UIEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { customerPath } from '@/features/customers/index.ts';
import { useRenderCount } from '../hooks/useLivePipeline.ts';
import { useLiveValue } from '../hooks/useLiveValue.ts';
import { getFormatters } from '../lib/format.ts';
import { useLiveRuntime } from '../runtime.ts';
import { selectFeed } from '../selectors.ts';
import type { LiveEvent } from '../store.ts';

export const FEED_THROTTLE_MS = 200;
const ROW_HEIGHT = 44;
/** Scrolling further than this from the top pauses the feed. */
const AUTO_PAUSE_SCROLL_PX = 48;

interface Frozen {
  readonly items: readonly LiveEvent[];
  readonly receivedAt: number;
}

function FeedRow({ event, language }: { event: LiveEvent; language: string }) {
  const { t } = useTranslation('live-dashboard');
  const f = getFormatters(language);
  const amount = event.properties.amount;
  const currency = event.properties.currency;
  return (
    <div className="flex h-full items-center gap-3 border-b px-3 text-sm">
      <time dateTime={event.occurredAt} className="w-20 shrink-0 tabular-nums text-muted-foreground">
        {f.timeWithSeconds.format(event.at)}
      </time>
      {/* Cross-link: the event opens its customer's 360 page. The hidden text makes each link's
          name unique ("Purchase, customer cus_000042"), and starts with the visible words. */}
      <Link
        to={customerPath(event.customerId)}
        className="w-28 shrink-0 truncate font-medium text-primary underline-offset-4 hover:underline"
      >
        {t(`eventType.${event.type}`)}
        <span className="sr-only">{t('feed.customer', { id: event.customerId })}</span>
      </Link>
      <Badge tone="outline" className="shrink-0">
        {t(`channel.${event.channel}`)}
      </Badge>
      <span className="min-w-0 flex-1 truncate">{event.city}</span>
      {typeof amount === 'number' && typeof currency === 'string' ? (
        <span className="shrink-0 tabular-nums">{f.currency(amount, currency)}</span>
      ) : null}
    </div>
  );
}

/**
 * The live feed card.
 * @example <EventFeed naive={false} />
 */
export function EventFeed({ naive, className }: { naive: boolean; className?: string }) {
  const { t, i18n } = useTranslation('live-dashboard');
  const { store, meter } = useLiveRuntime();
  const live = useLiveValue(store, selectFeed, naive ? 0 : FEED_THROTTLE_MS);
  const [frozen, setFrozen] = useState<Frozen | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useRenderCount(meter, 'feed');

  const items = frozen?.items ?? live.items;
  const newCount = frozen ? live.received - frozen.receivedAt : 0;
  const f = getFormatters(i18n.language);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
    // WHY a key from the event: index keys would move every row when a new event arrives on top.
    getItemKey: (index) => items[index]?.id ?? index,
  });

  const pause = () => {
    setFrozen({ items: live.items, receivedAt: live.received });
  };
  const resume = () => {
    setFrozen(null);
    scrollRef.current?.scrollTo({ top: 0 });
  };
  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    if (!frozen && event.currentTarget.scrollTop > AUTO_PAUSE_SCROLL_PX) pause();
  };

  return (
    <Card className={className}>
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
        <div className="grid gap-1">
          <CardTitle as="h2" className="text-base">
            {t('feed.title')}
          </CardTitle>
          <CardDescription>{t('feed.description', { value: f.integer.format(items.length) })}</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={frozen ? resume : pause} aria-pressed={frozen !== null}>
          {frozen ? <Play aria-hidden /> : <Pause aria-hidden />}
          {frozen ? t('feed.resume') : t('feed.pause')}
        </Button>
      </CardHeader>
      <CardContent className="relative">
        {/* Announced politely when the count changes; empty when not paused. */}
        {/* PITFALL: this full-width strip sits over the first rows. Without pointer-events-none it
            swallows clicks on the row links below it; only the pill itself takes clicks. */}
        <div aria-live="polite" className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
          {frozen ? (
            <Button size="sm" className="pointer-events-auto rounded-full shadow-md" onClick={resume}>
              {t('feed.newEvents', { value: f.integer.format(newCount) })}
            </Button>
          ) : null}
        </div>
        {items.length === 0 ? (
          <EmptyState
            icon={<Inbox className="size-8" aria-hidden />}
            title={t('states.waiting')}
            description={t('feed.empty')}
          />
        ) : (
          <div
            ref={scrollRef}
            onScroll={onScroll}
            role="region"
            aria-label={t('feed.title')}
            // Focusable so keyboard users can scroll it with the arrow keys.
            tabIndex={0}
            className="h-80 overflow-y-auto rounded-md border focus-visible:outline-2 focus-visible:outline-(--ring)"
          >
            <ul className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
              {virtualizer.getVirtualItems().map((row) => {
                const event = items[row.index];
                if (!event) return null;
                return (
                  <li
                    key={row.key}
                    aria-setsize={items.length}
                    aria-posinset={row.index + 1}
                    className="absolute inset-x-0 top-0"
                    style={{ height: ROW_HEIGHT, transform: `translateY(${row.start}px)` }}
                  >
                    <FeedRow event={event} language={i18n.language} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
