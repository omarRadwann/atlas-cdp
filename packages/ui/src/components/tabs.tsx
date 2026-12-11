/**
 * WHAT   `Tabs`: tabbed panels (Radix Tabs) as compound components.
 * WHY    Tabs need `role="tablist"`, arrow-key movement and the link between a tab and its panel.
 * TOPIC  Compound components; roving tab index; `useTransition` friendly.
 * HOW    `Tabs` holds the value; `TabsList`, `TabsTrigger`, `TabsContent` read it from context.
 *        Callers may wrap `onValueChange` in `startTransition` so a heavy panel does not block typing.
 * SEE    learn/react-internals/use-transition, learn/patterns/compound-components
 * TRADE-OFF  All panels exist in one component; for heavy panels, render the content lazily.
 * SAY IT "Tabs are a compound component: the parts share state through context."
 */
import { Tabs as RadixTabs } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const Tabs = RadixTabs.Root;

/** The row of tab buttons. @example <TabsList aria-label="Views">...</TabsList> */
export function TabsList({ className, ...props }: ComponentProps<typeof RadixTabs.List>) {
  return (
    <RadixTabs.List
      className={cn('inline-flex h-9 items-center gap-1 rounded-md bg-muted p-1', className)}
      {...props}
    />
  );
}

/** One tab button. @example <TabsTrigger value="table">Table</TabsTrigger> */
export function TabsTrigger({ className, ...props }: ComponentProps<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cn(
        'inline-flex h-7 items-center rounded-sm px-3 text-sm font-medium text-muted-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm',
        className,
      )}
      {...props}
    />
  );
}

/** The panel for one tab. @example <TabsContent value="table"><Table /></TabsContent> */
export function TabsContent({ className, ...props }: ComponentProps<typeof RadixTabs.Content>) {
  return <RadixTabs.Content className={cn('mt-3', className)} {...props} />;
}
