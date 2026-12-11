/**
 * WHAT   `DataTable`: a headless TanStack Table v9 wrapped in a compound component API, with
 *        sorting, column visibility, row selection and optional row virtualisation.
 * WHY    Many screens show tables (customers, segments, events). One accessible table with
 *        the same keyboard and screen reader behaviour everywhere.
 * TOPIC  Headless UI (TanStack Table); compound components; virtualisation; table ARIA.
 * HOW    1. `useDataTable({ data, columns })` creates the table and owns sorting, visibility
 *           and selection state (TanStack v9: features are registered with `tableFeatures`).
 *        2. `<DataTable table={table} label="...">` puts it in context.
 *        3. Parts read it: `DataTableToolbar`, `DataTableColumnToggle`, `DataTableGrid`,
 *           `DataTableSelectionSummary`. The caller arranges them freely.
 *        `DataTableGrid` with `virtual` renders only the visible rows plus spacer rows, and sets
 *        `aria-rowcount` / `aria-rowindex` so screen readers still know the real size.
 *        Selection is announced by each row's checkbox: `aria-selected` is only valid on
 *        `role="grid"`, and a grid needs a cell-by-cell keyboard model we do not build here.
 * TRADE-OFF  Headless means we write the markup; in return we own the styles and the ARIA.
 *        Spacer rows keep native table layout; a div grid would be easier to virtualise but
 *        loses table semantics.
 * SAY IT "TanStack Table gives the logic, we give the markup; virtualisation renders 30 rows of 100,000."
 * SEE    learn/performance/virtualization, learn/patterns/compound-components
 */
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type ColumnVisibilityState,
  type ReactTable,
  type RowData,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from 'lucide-react';
import { createContext, use, useRef, useState, type ReactNode } from 'react';
import { Button } from '../components/button.tsx';
import { Checkbox } from '../components/checkbox.tsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '../components/dropdown-menu.tsx';
import { cn } from '../lib/cn.ts';

/**
 * The table features every DataTable uses.
 * PITFALL: keep this at module scope. A new object per render makes TanStack rebuild row models.
 */
export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, basic: sortFn_basic, datetime: sortFn_datetime },
});
export type DataTableFeatures = typeof dataTableFeatures;
export type DataTableColumn<TData extends RowData> = ColumnDef<DataTableFeatures, TData>;
export type DataTableInstance<TData extends RowData> = ReactTable<DataTableFeatures, TData>;

/**
 * Column helper bound to the DataTable features.
 * @example
 * const col = createDataTableColumnHelper<Customer>();
 * const columns = col.columns([col.accessor('city', { header: 'City' })]);
 */
export function createDataTableColumnHelper<TData extends RowData>() {
  return createColumnHelper<DataTableFeatures, TData>();
}

/**
 * A checkbox column for row selection (header checkbox selects all).
 * @example
 * const columns = [selectionColumn<Customer>(), ...dataColumns];
 */
export function selectionColumn<TData extends RowData>(
  labels = { all: 'Select all rows', row: 'Select row' },
): DataTableColumn<TData> {
  return createDataTableColumnHelper<TData>().display({
    id: '__select',
    enableSorting: false,
    enableHiding: false,
    header: ({ table }) => (
      <Checkbox
        aria-label={labels.all}
        checked={table.getIsAllRowsSelected() ? true : table.getIsSomeRowsSelected() ? 'indeterminate' : false}
        onCheckedChange={(value) => {
          table.toggleAllRowsSelected(value === true);
        }}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label={labels.row}
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onCheckedChange={(value) => {
          row.toggleSelected(value === true);
        }}
      />
    ),
  });
}

export interface UseDataTableOptions<TData extends RowData> {
  data: readonly TData[];
  columns: readonly DataTableColumn<TData>[];
  getRowId: (row: TData, index: number) => string;
  /** Sorting done by the server: the table shows rows in the given order and reports changes. */
  manualSorting?: boolean;
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  enableRowSelection?: boolean;
}

/**
 * Creates a DataTable instance with local sorting, visibility and selection state.
 * Pass `sorting` + `onSortingChange` to control sorting (e.g. from URL search params).
 * @example
 * const table = useDataTable({ data, columns, getRowId: (c) => c.id });
 */
export function useDataTable<TData extends RowData>(options: UseDataTableOptions<TData>): DataTableInstance<TData> {
  const [localSorting, setLocalSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});
  const sorting = options.sorting ?? localSorting;

  return useTable({
    features: dataTableFeatures,
    data: options.data,
    columns: options.columns,
    getRowId: options.getRowId,
    manualSorting: options.manualSorting ?? false,
    enableRowSelection: options.enableRowSelection ?? true,
    state: { sorting, rowSelection, columnVisibility },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      if (options.onSortingChange) options.onSortingChange(next);
      else setLocalSorting(next);
    },
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
  });
}

/** The row type as the context sees it (erased; see the cast in DataTable). */
type ErasedRow = Record<string, unknown>;

interface DataTableContextValue {
  table: DataTableInstance<ErasedRow>;
  label: string;
}

const DataTableContext = createContext<DataTableContextValue | null>(null);

function useDataTableContext(part: string): DataTableContextValue {
  // React 19 `use` reads context (and may be called conditionally, unlike useContext).
  const value = use(DataTableContext);
  if (!value) throw new Error(`<${part}> must be inside <DataTable>`);
  return value;
}

export interface DataTableProps<TData extends RowData> {
  table: DataTableInstance<TData>;
  /** Accessible name of the table (caption, read by screen readers). */
  label: string;
  children: ReactNode;
  className?: string;
}

/**
 * Root of the compound table. Holds the instance in context.
 * @example
 * <DataTable table={table} label="Customers">
 *   <DataTableToolbar><DataTableColumnToggle /></DataTableToolbar>
 *   <DataTableGrid virtual={{ height: 480 }} />
 * </DataTable>
 */
export function DataTable<TData extends RowData>({ table, label, children, className }: DataTableProps<TData>) {
  // WHY a cast: parts only use row-type-independent methods (headers, rows, cells), so erasing
  // TData to a plain record is safe; context cannot carry a generic type parameter.
  const value: DataTableContextValue = { table: table as unknown as DataTableInstance<ErasedRow>, label };
  return (
    <DataTableContext value={value}>
      <div className={cn('flex flex-col gap-2', className)}>{children}</div>
    </DataTableContext>
  );
}

/** A row above the table for search, filters and the column toggle. @example <DataTableToolbar>...</DataTableToolbar> */
export function DataTableToolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2', className)}>{children}</div>;
}

/** A menu to show or hide columns. @example <DataTableColumnToggle label="Columns" /> */
export function DataTableColumnToggle({ label = 'Columns' }: { label?: string }) {
  const { table } = useDataTableContext('DataTableColumnToggle');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="ms-auto">
          <Columns3 aria-hidden />
          {label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        {table
          .getAllLeafColumns()
          .filter((column) => column.getCanHide())
          .map((column) => (
            <label key={column.id} className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-muted">
              <Checkbox checked={column.getIsVisible()} onCheckedChange={(v) => column.toggleVisibility(v === true)} />
              {typeof column.columnDef.header === 'string' ? column.columnDef.header : column.id}
            </label>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Shows "N of M selected" in a polite live region. @example <DataTableSelectionSummary /> */
export function DataTableSelectionSummary({ format }: { format?: (selected: number, total: number) => string }) {
  const { table } = useDataTableContext('DataTableSelectionSummary');
  const selected = table.getSelectedRowModel().rows.length;
  const total = table.getRowModel().rows.length;
  const text = format ? format(selected, total) : `${String(selected)} of ${String(total)} selected`;
  return (
    <p className="text-sm text-muted-foreground" aria-live="polite">
      {text}
    </p>
  );
}

export interface DataTableGridProps {
  /** Turn on row virtualisation inside a scroll box of this height (px). */
  virtual?: { height: number; rowHeight?: number; overscan?: number };
  /** Total rows on the server, when `data` holds only some of them (for aria-rowcount). */
  totalRowCount?: number;
  /** Shown when there are no rows. */
  empty?: ReactNode;
  onRowMouseEnter?: (rowId: string) => void;
}

/**
 * The table itself: header with sort buttons and the body (optionally virtualised).
 * @example <DataTableGrid virtual={{ height: 480, rowHeight: 40 }} totalRowCount={100000} />
 */
export function DataTableGrid({ virtual, totalRowCount, empty, onRowMouseEnter }: DataTableGridProps) {
  const { table, label } = useDataTableContext('DataTableGrid');
  const scrollRef = useRef<HTMLDivElement>(null);
  const rows = table.getRowModel().rows;
  const rowHeight = virtual?.rowHeight ?? 40;

  const virtualizer = useVirtualizer({
    count: virtual ? rows.length : 0,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: virtual?.overscan ?? 8,
  });

  const items = virtual ? virtualizer.getVirtualItems() : [];
  const visible = virtual
    ? items.map((item) => ({ row: rows[item.index], index: item.index }))
    : rows.map((row, index) => ({ row, index }));
  const padTop = virtual ? (items[0]?.start ?? 0) : 0;
  const padBottom = virtual ? virtualizer.getTotalSize() - (items.at(-1)?.end ?? 0) : 0;
  const columnCount = table.getVisibleLeafColumns().length;

  return (
    <div
      ref={scrollRef}
      // WHY a focusable region: keyboard users must be able to scroll a scroll box.
      tabIndex={0}
      role="region"
      aria-label={label}
      className="overflow-auto rounded-md border"
      style={virtual ? { height: virtual.height } : undefined}
    >
      <table
        className="w-full caption-bottom border-collapse text-sm"
        aria-rowcount={(totalRowCount ?? rows.length) + 1}
      >
        <caption className="sr-only">{label}</caption>
        <thead className="sticky top-0 z-(--z-sticky) bg-muted">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} aria-rowindex={1}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                const ariaSort = sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined;
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={ariaSort}
                    className="h-10 px-3 text-start font-medium text-muted-foreground"
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 hover:text-foreground"
                        onClick={() => header.column.toggleSorting()}
                      >
                        <table.FlexRender header={header} />
                        {sorted === 'asc' ? (
                          <ArrowUp className="size-3.5" aria-hidden />
                        ) : sorted === 'desc' ? (
                          <ArrowDown className="size-3.5" aria-hidden />
                        ) : (
                          <ArrowUpDown className="size-3.5 opacity-40" aria-hidden />
                        )}
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {padTop > 0 ? (
            <tr aria-hidden style={{ height: padTop }}>
              <td colSpan={columnCount} />
            </tr>
          ) : null}
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columnCount} className="p-6 text-center text-muted-foreground">
                {empty ?? 'No rows'}
              </td>
            </tr>
          ) : (
            visible.map(({ row, index }) =>
              row ? (
                <tr
                  key={row.id}
                  aria-rowindex={index + 2}
                  style={virtual ? { height: rowHeight } : undefined}
                  onMouseEnter={onRowMouseEnter ? () => onRowMouseEnter(row.id) : undefined}
                  className="border-t data-[selected=true]:bg-primary-soft hover:bg-muted/60"
                  data-selected={row.getIsSelected()}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-2">
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ) : null,
            )
          )}
          {padBottom > 0 ? (
            <tr aria-hidden style={{ height: padBottom }}>
              <td colSpan={columnCount} />
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
