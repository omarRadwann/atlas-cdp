/**
 * WHAT   Stories for DataTable: a small sortable/selectable table and a 10,000-row virtual one.
 * TOPIC  Storybook: showing performance features (virtualisation) in isolation.
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  DataTable,
  DataTableColumnToggle,
  DataTableGrid,
  DataTableSelectionSummary,
  DataTableToolbar,
  createDataTableColumnHelper,
  selectionColumn,
  useDataTable,
} from '../data-table/data-table.tsx';

interface Row {
  id: string;
  name: string;
  city: string;
  value: number;
}
const col = createDataTableColumnHelper<Row>();
const columns = [
  selectionColumn<Row>(),
  ...col.columns([
    col.accessor('name', { header: 'Name' }),
    col.accessor('city', { header: 'City' }),
    col.accessor('value', { header: 'Lifetime value' }),
  ]),
];
const cityList = ['Dubai', 'Riyadh', 'Doha', 'Muscat', 'Manama'];
const makeRows = (n: number): Row[] =>
  Array.from({ length: n }, (_, i) => ({
    id: String(i),
    name: `Customer ${String(i + 1)}`,
    city: cityList[i % 5] ?? 'Dubai',
    value: (i * 37) % 5000,
  }));
const small = makeRows(8);
const large = makeRows(10_000);

function Demo({ rows, virtual }: { rows: Row[]; virtual: boolean }) {
  const table = useDataTable({ data: rows, columns, getRowId: (r) => r.id });
  return (
    <DataTable table={table} label="Demo customers">
      <DataTableToolbar>
        <DataTableSelectionSummary />
        <DataTableColumnToggle />
      </DataTableToolbar>
      <DataTableGrid {...(virtual ? { virtual: { height: 420 } } : {})} />
    </DataTable>
  );
}

const meta = { title: 'Components/DataTable' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Basic: Story = { render: () => <Demo rows={small} virtual={false} /> };
export const Virtualized: Story = { render: () => <Demo rows={large} virtual /> };
