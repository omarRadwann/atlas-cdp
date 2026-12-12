/**
 * WHAT   `CustomerGrid`: the customer table used by BOTH list modes. It owns the columns, server
 *        sorting through the URL, the column chooser, row selection and the bulk-tag action.
 * WHY    The two modes differ only in how rows arrive (pages vs infinite cursor). Sharing the grid
 *        means the comparison is fair: same columns, same sorting, same selection.
 * TOPIC  TanStack Table (headless) through the design-system `DataTable`; controlled sorting;
 *        manual (server) sorting; row selection across pages; stable column definitions.
 * HOW    - Columns are built once per language with `useMemo`. Sortable column ids equal the
 *          server's sort fields, so a header click maps straight to `?sort=-lifetimeValue`.
 *        - `manualSorting: true`: the table shows rows in the server's order and only REPORTS the
 *          click; we write the new sort to the URL, which changes the query key and refetches.
 *        - Selection is keyed by customer id (`getRowId`), so it survives page changes. It is
 *          cleared when the filters change, because hidden rows should not stay selected.
 *        - `virtual` turns on row virtualisation (infinite mode): ~30 rows in the DOM, not 10,000.
 * TRADE-OFF  Server sorting costs a request per click, but it is the only correct way when the
 *        browser holds one page of 100,000 rows. Sorting the visible page locally would lie.
 * SAY IT "The grid is headless TanStack Table: the server sorts, the URL holds the sort, the table only reports clicks."
 * SEE    packages/ui/src/data-table/data-table.tsx, apps/portal/src/features/customers/components/PagedCustomerList.tsx
 */
import type { Customer } from '@atlas/domain';
import { isCustomerSort, parseSort, type CustomerFilters, type CustomerSort } from '@atlas/domain/customers';
import {
  Badge,
  Button,
  DataTable,
  DataTableColumnToggle,
  DataTableGrid,
  DataTableToolbar,
  createDataTableColumnHelper,
  selectionColumn,
  useDataTable,
  type DataTableColumn,
} from '@atlas/ui';
import type { SortingState } from '@tanstack/react-table';
import type { TFunction } from 'i18next';
import { Tags } from 'lucide-react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useHasPermission } from '@/app/store/hooks.ts';
import { usePrefetchCustomer } from '../hooks/usePrefetchCustomer.ts';
import { formatters } from '../lib/format.ts';
import { BulkTagDialog } from './BulkTagDialog.tsx';
import { TierBadge } from './TierBadge.tsx';

/** Start loading the next page when less than this many pixels are left to scroll (about 10 rows). */
const NEAR_END_PX = 440;

/** URL sort string -> TanStack sorting state. */
function toSortingState(sort: CustomerSort): SortingState {
  const { field, direction } = parseSort(sort);
  return [{ id: field, desc: direction === 'desc' }];
}

/** TanStack sorting state -> URL sort string. An empty state means "back to the default". */
function fromSortingState(sorting: SortingState): CustomerSort {
  const first = sorting[0];
  if (!first) return 'id';
  const sort = first.desc ? `-${first.id}` : first.id;
  // The type guard turns a plain column id into our sort type, with no cast.
  return isCustomerSort(sort) ? sort : 'id';
}

interface ColumnOptions {
  t: TFunction<'customers'>;
  language: string;
  listSearch: string;
  onLinkFocus: (id: string) => void;
}

/**
 * Builds the column definitions.
 * PITFALL: build columns in `useMemo` (or at module scope). A new array every render makes
 * TanStack Table rebuild its column model and every cell re-renders.
 */
function buildColumns({ t, language, listSearch, onLinkFocus }: ColumnOptions): DataTableColumn<Customer>[] {
  const col = createDataTableColumnHelper<Customer>();
  const format = formatters(language);
  return [
    selectionColumn<Customer>({ all: t('table.selectAll'), row: t('table.selectRow') }),
    ...col.columns([
      col.accessor((c) => `${c.firstName} ${c.lastName}`, {
        id: 'name',
        header: t('columns.name'),
        enableHiding: false,
        cell: ({ row, getValue }) => (
          <Link
            to={`/customers/${row.original.id}`}
            // WHY state: Customer 360 can link "back" to this exact list (filters, page, mode).
            state={{ listSearch }}
            onFocus={() => {
              onLinkFocus(row.original.id);
            }}
            className="font-medium text-primary hover:underline"
          >
            {getValue()}
          </Link>
        ),
      }),
      col.accessor('id', {
        header: t('columns.id'),
        cell: ({ getValue }) => <span className="font-mono text-xs text-muted-foreground">{getValue()}</span>,
      }),
      col.accessor('email', {
        header: t('columns.email'),
        enableSorting: false,
        // WHY dir="ltr": an email is Latin text; inside an RTL page "@" and dots would jump around.
        cell: ({ getValue }) => <span dir="ltr">{getValue()}</span>,
      }),
      col.accessor('city', { header: t('columns.city'), enableSorting: false }),
      col.accessor('tier', {
        header: t('columns.tier'),
        enableSorting: false,
        cell: ({ getValue }) => <TierBadge tier={getValue()} />,
      }),
      col.accessor('tags', {
        header: t('columns.tags'),
        enableSorting: false,
        cell: ({ getValue }) => (
          <span className="flex flex-wrap gap-1">
            {getValue().map((tag) => (
              <Badge key={tag} tone="outline">
                {tag}
              </Badge>
            ))}
          </span>
        ),
      }),
      col.accessor('lifetimeValue', {
        header: t('columns.lifetimeValue'),
        cell: ({ getValue }) => <span className="tabular-nums">{format.money(getValue())}</span>,
      }),
      col.accessor('lastSeenAt', {
        header: t('columns.lastSeenAt'),
        cell: ({ getValue }) => format.date(getValue()),
      }),
    ]),
  ];
}

export interface CustomerGridProps {
  rows: readonly Customer[];
  filters: CustomerFilters;
  onSortChange: (sort: CustomerSort) => void;
  /** Old rows are on screen while new ones load: dim the table and mark it busy. */
  stale: boolean;
  /** Virtualise rows (infinite mode). */
  virtual?: boolean;
  /** Content for the empty table. */
  empty: ReactNode;
  /** Extra toolbar content (e.g. the page size). */
  toolbarExtra?: ReactNode;
  /** Called when the user scrolls close to the end of the table (infinite mode). */
  onNearEnd?: () => void;
}

/**
 * The customer table with toolbar, used by both list modes.
 * @example
 * <CustomerGrid rows={page.items} filters={filters} onSortChange={(sort) => update({ sort })} stale={false} empty="No rows" />
 */
export function CustomerGrid({
  rows,
  filters,
  onSortChange,
  stale,
  virtual = false,
  empty,
  toolbarExtra,
  onNearEnd,
}: CustomerGridProps) {
  const { t, i18n } = useTranslation('customers');
  const location = useLocation();
  const canWrite = useHasPermission('customers:write');
  const { prefetch, cancel } = usePrefetchCustomer();
  const [bulkOpen, setBulkOpen] = useState(false);

  const columns = useMemo(
    () => buildColumns({ t, language: i18n.language, listSearch: location.search, onLinkFocus: prefetch }),
    [t, i18n.language, location.search, prefetch],
  );
  const sorting = useMemo(() => toSortingState(filters.sort), [filters.sort]);

  const table = useDataTable({
    data: rows,
    columns,
    getRowId: (customer) => customer.id,
    manualSorting: true,
    sorting,
    onSortingChange: (next) => {
      onSortChange(fromSortingState(next));
    },
    enableRowSelection: canWrite,
  });

  // WHY an effect: selection lives inside the table instance. When the filters change, rows the
  // user can no longer see must not stay selected (a bulk action would touch hidden people).
  const filtersKey = JSON.stringify(filters);
  // PITFALL: the table object is a new object on every render. With `table` as a dependency, the
  // reset re-renders, the new render brings a new `table`, the effect runs again: an endless loop.
  // So the effect reads the newest table through a ref and depends on the filters only.
  const tableRef = useRef(table);
  useLayoutEffect(() => {
    tableRef.current = table;
  });
  useEffect(() => {
    const current = tableRef.current;
    // Skip the state update (and its re-render) when nothing is selected.
    if (current.getSelectedRowIds().length > 0) current.resetRowSelection(true);
  }, [filtersKey]);

  const selectedIds = table.getSelectedRowIds();

  // Native listeners on the wrapper (not JSX props): this div is not interactive itself, it only
  // watches what happens inside the design-system grid.
  const wrapperRef = useRef<HTMLDivElement>(null);
  const nearEndRef = useRef(onNearEnd);
  // WHY a ref: the listener is added once; the ref always points at the newest callback.
  useLayoutEffect(() => {
    nearEndRef.current = onNearEnd;
  });
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const onScroll = (event: Event) => {
      const box = event.target;
      if (!(box instanceof HTMLElement) || !nearEndRef.current) return;
      const remaining = box.scrollHeight - box.scrollTop - box.clientHeight;
      if (remaining < NEAR_END_PX) nearEndRef.current();
    };
    // WHY capture: scroll events do not bubble, but the capture phase still passes through this
    // parent, so we can watch the grid's own scroll box from outside it.
    // WHY passive: we never call preventDefault, so the browser can scroll without waiting for us.
    wrapper.addEventListener('scroll', onScroll, { capture: true, passive: true });
    wrapper.addEventListener('mouseleave', cancel);
    return () => {
      wrapper.removeEventListener('scroll', onScroll, { capture: true });
      wrapper.removeEventListener('mouseleave', cancel);
    };
  }, [cancel]);

  return (
    <DataTable table={table} label={t('table.label')}>
      <DataTableToolbar>
        {canWrite ? (
          <>
            <p className="text-sm text-muted-foreground" aria-live="polite">
              {t('table.selected', { n: formatters(i18n.language).number(selectedIds.length) })}
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={selectedIds.length === 0}
              onClick={() => {
                setBulkOpen(true);
              }}
            >
              <Tags aria-hidden />
              {t('bulk.open')}
            </Button>
            {selectedIds.length > 0 ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  table.resetRowSelection(true);
                }}
              >
                {t('table.clearSelection')}
              </Button>
            ) : null}
          </>
        ) : null}
        {toolbarExtra}
        <DataTableColumnToggle label={t('table.columns')} />
      </DataTableToolbar>
      <div
        aria-busy={stale}
        // WHY dim instead of a spinner: the user keeps reading old rows while new ones load.
        className={stale ? 'opacity-60 transition-opacity motion-reduce:transition-none' : 'transition-opacity'}
        ref={wrapperRef}
      >
        <DataTableGrid
          {...(virtual ? { virtual: { height: 560, rowHeight: 44 } } : {})}
          empty={empty}
          onRowMouseEnter={prefetch}
        />
      </div>
      {canWrite ? (
        <BulkTagDialog
          open={bulkOpen}
          onOpenChange={setBulkOpen}
          ids={selectedIds}
          onDone={() => {
            table.resetRowSelection(true);
          }}
        />
      ) : null}
    </DataTable>
  );
}
