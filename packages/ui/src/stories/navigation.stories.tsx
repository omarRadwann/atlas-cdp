/**
 * WHAT   Stories for navigation components: Tabs, Breadcrumbs, Pagination.
 * TOPIC  Storybook: keyboard and RTL checks (use the Direction toolbar).
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Breadcrumbs } from '../components/breadcrumbs.tsx';
import { Pagination } from '../components/pagination.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/tabs.tsx';

const meta = { title: 'Primitives/Navigation' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const TabsStory: Story = {
  name: 'Tabs',
  render: () => (
    <Tabs defaultValue="table">
      <TabsList aria-label="View">
        <TabsTrigger value="table">Table</TabsTrigger>
        <TabsTrigger value="chart">Chart</TabsTrigger>
      </TabsList>
      <TabsContent value="table">Table view</TabsContent>
      <TabsContent value="chart">Chart view</TabsContent>
    </Tabs>
  ),
};
export const BreadcrumbsStory: Story = {
  name: 'Breadcrumbs',
  render: () => (
    <Breadcrumbs
      items={[{ label: 'Home', href: '#' }, { label: 'Customers', href: '#' }, { label: 'Aisha Al Amiri' }]}
    />
  ),
};
export const PaginationStory: Story = {
  name: 'Pagination',
  render: function Render() {
    const [page, setPage] = useState(1);
    return <Pagination page={page} pageSize={50} total={100000} onPageChange={setPage} />;
  },
};
