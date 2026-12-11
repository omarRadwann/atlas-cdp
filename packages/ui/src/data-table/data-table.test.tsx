/**
 * WHAT   Tests for DataTable: ARIA row count, sorting, selection and virtualisation.
 * TOPIC  Testing headless tables through the accessibility tree.
 */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '../test/axe.ts';
import {
  DataTable,
  DataTableGrid,
  DataTableSelectionSummary,
  createDataTableColumnHelper,
  selectionColumn,
  useDataTable,
} from './data-table.tsx';

interface Person {
  id: string;
  name: string;
  age: number;
}

const col = createDataTableColumnHelper<Person>();
const columns = [
  selectionColumn<Person>(),
  ...col.columns([col.accessor('name', { header: 'Name' }), col.accessor('age', { header: 'Age' })]),
];
const people: Person[] = [
  { id: '1', name: 'Noura', age: 31 },
  { id: '2', name: 'Faisal', age: 25 },
  { id: '3', name: 'Layla', age: 40 },
];

function PeopleTable({ data = people, virtual }: { data?: Person[]; virtual?: { height: number } }) {
  const table = useDataTable({ data, columns, getRowId: (p) => p.id });
  return (
    <DataTable table={table} label="People">
      <DataTableGrid {...(virtual ? { virtual } : {})} />
      <DataTableSelectionSummary />
    </DataTable>
  );
}

describe('DataTable', () => {
  it('exposes the row count and sorts by a column', async () => {
    const user = userEvent.setup();
    render(<PeopleTable />);
    const table = screen.getByRole('table', { name: 'People' });
    expect(table).toHaveAttribute('aria-rowcount', '4');
    await user.click(screen.getByRole('button', { name: 'Name' }));
    const header = screen.getByRole('columnheader', { name: 'Name' });
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    const firstRow = screen.getAllByRole('row')[1];
    expect(firstRow && within(firstRow).getByText('Faisal')).toBeInTheDocument();
    // PITFALL: TanStack sorts number columns descending first by default.
    await user.click(screen.getByRole('button', { name: 'Age' }));
    expect(screen.getByRole('columnheader', { name: 'Age' })).toHaveAttribute('aria-sort', 'descending');
  });

  it('selects rows and announces the count', async () => {
    const user = userEvent.setup();
    render(<PeopleTable />);
    await user.click(screen.getByRole('checkbox', { name: 'Select all rows' }));
    expect(screen.getByText('3 of 3 selected')).toBeInTheDocument();
  });

  it('renders only a window of rows when virtual', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ id: String(i), name: `P${String(i)}`, age: i % 90 }));
    render(<PeopleTable data={many} virtual={{ height: 400 }} />);
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '5001');
    // jsdom has no layout, so the virtualizer renders at most the overscan window.
    expect(screen.getAllByRole('row').length).toBeLessThan(100);
  });

  it('has no axe violations', async () => {
    const { container } = render(<PeopleTable />);
    await expectNoAxeViolations(container);
  });
});
