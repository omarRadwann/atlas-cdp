/**
 * WHAT   `EventTimeline`: the customer's events, newest first, ten at a time, with "Show more".
 * WHY    A customer can have many events; loading all of them up front is slow and mostly unread.
 *        Cursor paging loads the next ten only when asked.
 * TOPIC  `useSuspenseInfiniteQuery`; cursor paging; semantic lists with `<time>`; focus after load.
 * HOW    The first page suspends (the panel's Suspense shows a skeleton). "Show more" calls
 *        `fetchNextPage`; the button shows a spinner meanwhile. After new items arrive, focus moves
 *        to the first new item, so keyboard users continue where they were.
 * TRADE-OFF  A button instead of auto-loading on scroll: the timeline sits inside a page that
 *        scrolls, and auto-loading there would push the footer away forever.
 * SAY IT "Suspense for the first page, fetchNextPage for the rest, and move focus to the new content."
 * SEE    apps/portal/src/features/customers/api.ts (customerEventsQuery)
 */
import type { EventType } from '@atlas/domain';
import { Badge, Button } from '@atlas/ui';
import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { CircleDollarSign, Eye, LogIn, MailOpen, ShoppingCart, Smartphone, type LucideIcon } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { customerEventsQuery } from '../../api.ts';
import { describeError } from '../../lib/describe-error.ts';
import { formatters } from '../../lib/format.ts';

const ICONS = {
  page_view: Eye,
  add_to_cart: ShoppingCart,
  purchase: CircleDollarSign,
  email_open: MailOpen,
  app_open: Smartphone,
  sign_up: LogIn,
} as const satisfies Record<EventType, LucideIcon>;

/**
 * Paged event timeline for one customer.
 * @example <EventTimeline customerId="cus_000042" />
 */
export function EventTimeline({ customerId }: { customerId: string }) {
  const { t, i18n } = useTranslation('customers');
  const http = useHttpClient();
  const query = useSuspenseInfiniteQuery(customerEventsQuery(http, customerId));
  const format = formatters(i18n.language);
  const events = query.data.pages.flatMap((page) => page.items);

  // Remember how many items there were when "Show more" was pressed, then focus the first new one.
  const focusFrom = useRef<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const from = focusFrom.current;
    if (from === null || events.length <= from) return;
    focusFrom.current = null;
    const item = listRef.current?.children[from];
    if (item instanceof HTMLElement) item.focus();
  }, [events.length]);

  if (events.length === 0) return <p className="text-sm text-muted-foreground">{t('timeline.empty')}</p>;

  return (
    <div className="grid gap-3">
      <ol ref={listRef} className="grid gap-2">
        {events.map((event) => {
          const Icon = ICONS[event.type];
          const amount = event.properties.amount;
          return (
            // tabIndex -1: focusable by script (after "Show more"), not in the Tab order.
            <li key={event.id} tabIndex={-1} className="flex items-start gap-3 rounded-md px-2 py-1.5 outline-offset-2">
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <div className="grid flex-1 gap-0.5">
                <span className="text-sm font-medium">
                  {t(`eventTypes.${event.type}`)}
                  {typeof amount === 'number' ? ` · ${format.money(amount)}` : null}
                </span>
                <span className="text-xs text-muted-foreground">
                  <time dateTime={event.occurredAt}>{format.dateTime(event.occurredAt)}</time> · {event.city}
                </span>
              </div>
              <Badge tone="outline">{t(`channels.${event.channel}`)}</Badge>
            </li>
          );
        })}
      </ol>
      {query.isFetchNextPageError ? (
        <p role="alert" className="text-sm text-danger">
          {describeError(t, query.error)}
        </p>
      ) : null}
      {query.hasNextPage ? (
        <Button
          variant="outline"
          size="sm"
          className="justify-self-start"
          loading={query.isFetchingNextPage}
          onClick={() => {
            focusFrom.current = events.length;
            void query.fetchNextPage();
          }}
        >
          {t('timeline.more')}
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">{t('timeline.end', { n: format.number(events.length) })}</p>
      )}
    </div>
  );
}
