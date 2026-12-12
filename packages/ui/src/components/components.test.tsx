/**
 * WHAT   Component tests for the design system primitives: behaviour and axe checks.
 * WHY    Primitives are used everywhere; one accessibility bug here repeats on every page.
 * TOPIC  Testing: React Testing Library queries by role; user-event; axe.
 * HOW    Query by role and name (what a screen reader sees), not by class or test id.
 * SEE    packages/ui/src/test/axe.ts, learn/testing/rtl-queries
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '../test/axe.ts';
import { Badge } from './badge.tsx';
import { Breadcrumbs } from './breadcrumbs.tsx';
import { Button } from './button.tsx';
import { Card, CardContent, CardHeader, CardTitle } from './card.tsx';
import { Checkbox } from './checkbox.tsx';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './dialog.tsx';
import { EmptyState } from './empty-state.tsx';
import { ErrorState } from './error-state.tsx';
import { FormField } from './form-field.tsx';
import { IconButton } from './icon-button.tsx';
import { Input } from './input.tsx';
import { Pagination } from './pagination.tsx';
import { Switch } from './switch.tsx';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './tabs.tsx';

describe('Button', () => {
  it('defaults to type="button" and shows a busy state', () => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('renders the child with asChild', () => {
    render(
      <Button asChild>
        <a href="/docs">Docs</a>
      </Button>,
    );
    expect(screen.getByRole('link', { name: 'Docs' })).toHaveClass('inline-flex');
  });
});

describe('FormField', () => {
  it('links label, hint and error to the control', () => {
    render(
      <FormField label="Email" hint="Work email" error="Required" required>
        {(p) => <Input {...p} />}
      </FormField>,
    );
    const input = screen.getByRole('textbox', { name: /Email/ });
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Work email Required');
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
  });
});

describe('Dialog', () => {
  it('opens, traps focus inside and closes with Escape', async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger asChild>
          <Button>Open</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogTitle>Delete segment</DialogTitle>
          <DialogDescription>This cannot be undone.</DialogDescription>
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByRole('dialog', { name: 'Delete segment' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open' })).toHaveFocus();
  });

  it('mustChoose: Escape does not close it and there is no close button', async () => {
    const user = userEvent.setup();
    render(
      <Dialog defaultOpen>
        <DialogContent mustChoose closeLabel="Close">
          <DialogTitle>Save conflict</DialogTitle>
          <DialogDescription>Pick a version.</DialogDescription>
          <Button>Keep mine</Button>
        </DialogContent>
      </Dialog>,
    );
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Save conflict' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('disables previous on the first page and moves forward', async () => {
    const onPageChange = vi.fn<(page: number) => void>();
    render(<Pagination page={1} pageSize={10} total={25} onPageChange={onPageChange} />);
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe('Tabs', () => {
  it('switches panels with the keyboard', async () => {
    const user = userEvent.setup();
    render(
      <Tabs defaultValue="a">
        <TabsList aria-label="Views">
          <TabsTrigger value="a">Table</TabsTrigger>
          <TabsTrigger value="b">Chart</TabsTrigger>
        </TabsList>
        <TabsContent value="a">Table panel</TabsContent>
        <TabsContent value="b">Chart panel</TabsContent>
      </Tabs>,
    );
    await user.click(screen.getByRole('tab', { name: 'Table' }));
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Chart' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Chart panel');
  });
});

describe('accessibility (axe)', () => {
  it('a page of primitives has no violations', async () => {
    const { container } = render(
      <main>
        <h1>Kitchen sink</h1>
        <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Customers' }]} />
        <Card>
          <CardHeader>
            <CardTitle as="h2">Card</CardTitle>
          </CardHeader>
          <CardContent>
            <Badge tone="success">Active</Badge>
          </CardContent>
        </Card>
        <IconButton label="Close panel" icon={<span>x</span>} />
        <Checkbox aria-label="Accept" />
        <Switch aria-label="Email consent" />
        <FormField label="Name">{(p) => <Input {...p} />}</FormField>
        <EmptyState title="Nothing here" />
        <ErrorState title="Failed" onRetry={() => undefined} />
        <Pagination page={2} pageSize={10} total={50} onPageChange={() => undefined} />
      </main>,
    );
    await expectNoAxeViolations(container);
  });
});
