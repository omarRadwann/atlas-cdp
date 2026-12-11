/**
 * WHAT   Stories for feedback components: Badge, Skeleton, Spinner, Toast, EmptyState, ErrorState.
 * TOPIC  Storybook: UX states (loading, empty, error, success).
 */
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Badge } from '../components/badge.tsx';
import { Button } from '../components/button.tsx';
import { EmptyState } from '../components/empty-state.tsx';
import { ErrorState } from '../components/error-state.tsx';
import { Skeleton } from '../components/skeleton.tsx';
import { Spinner } from '../components/spinner.tsx';
import { Toaster, type ToastItem } from '../components/toast.tsx';

const meta = { title: 'Primitives/Feedback' } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Badges: Story = {
  render: () => (
    <div className="flex gap-2">
      {(['neutral', 'primary', 'success', 'warning', 'danger', 'outline'] as const).map((t) => (
        <Badge key={t} tone={t}>
          {t}
        </Badge>
      ))}
    </div>
  ),
};
export const Loading: Story = {
  render: () => (
    <div className="grid max-w-sm gap-2">
      <Spinner label="Loading customers" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-4 w-64" />
    </div>
  ),
};
export const Empty: Story = {
  render: () => (
    <EmptyState
      title="No segments yet"
      description="Create your first audience."
      action={<Button>Create segment</Button>}
    />
  ),
};
export const Error: Story = {
  render: () => (
    <ErrorState title="Could not load customers" description="500: Injected server error" onRetry={() => undefined} />
  ),
};
export const Toasts: Story = {
  render: function Render() {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    return (
      <>
        <Button
          onClick={() => setToasts((t) => [...t, { id: String(Date.now()), title: 'Segment saved', tone: 'success' }])}
        >
          Show toast
        </Button>
        <Toaster toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
      </>
    );
  },
};
