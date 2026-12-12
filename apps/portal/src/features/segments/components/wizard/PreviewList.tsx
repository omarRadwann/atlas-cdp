/**
 * WHAT   `PreviewList`: a virtualised list of the customers that match the segment (review step).
 * WHY    The preview can hold hundreds of rows. Rendering only the rows on screen keeps the
 *        review step fast, the same way the customer table handles 100,000 rows.
 * TOPIC  Virtualisation with TanStack Virtual; ARIA for virtual lists (`aria-setsize`, `aria-posinset`).
 * HOW    `useVirtualizer` knows the item count, the row height and the scroll element. It
 *        returns only the visible items plus a few extra (`overscan`), each with a `start`
 *        offset. A tall inner div keeps the scrollbar honest; rows are absolutely positioned.
 *        Screen readers cannot see the missing rows, so each row says "item 57 of 400".
 * TRADE-OFF  Fixed row height makes the maths trivial; variable heights need `measureElement`.
 * SAY IT "Virtualisation renders what is visible and fakes the rest with one tall spacer."
 * SEE    apps/portal/src/features/segments/routes/SegmentWizardRoute.tsx, learn/performance/virtualization
 */
import type { SampleCustomer } from '@atlas/domain/segments';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { numberFormat } from '@/shared/lib/intl.ts';

const ROW_HEIGHT = 44;

export interface PreviewListProps {
  readonly customers: readonly SampleCustomer[];
  readonly label: string;
}

/**
 * A virtual list of matching customers.
 * @example <PreviewList customers={estimate.sample} label="Preview of matching customers" />
 */
export function PreviewList({ customers, label }: PreviewListProps) {
  const { i18n } = useTranslation();
  const scrollRef = useRef<HTMLDivElement>(null);
  const format = numberFormat(i18n.language);
  const virtualizer = useVirtualizer({
    count: customers.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });

  return (
    // Scrollable regions must be focusable for keyboard users (axe scrollable-region-focusable).
    <div ref={scrollRef} role="region" aria-label={label} tabIndex={0} className="h-72 overflow-auto rounded-md border">
      <ul className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const customer = customers[item.index];
          if (!customer) return null;
          return (
            <li
              key={customer.id}
              aria-setsize={customers.length}
              aria-posinset={item.index + 1}
              className="absolute inset-x-0 flex items-center gap-3 border-b px-3 text-sm"
              style={{ height: ROW_HEIGHT, transform: `translateY(${String(item.start)}px)` }}
            >
              <span className="font-medium">
                {customer.firstName} {customer.lastName}
              </span>
              <span className="text-muted-foreground">{customer.city}</span>
              <span className="text-muted-foreground">{customer.tier}</span>
              <span className="ms-auto tabular-nums">{format.format(customer.lifetimeValue)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
