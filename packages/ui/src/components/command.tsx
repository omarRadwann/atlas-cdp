/**
 * WHAT   Styled wrappers around `cmdk`: Command, CommandInput, CommandList, CommandItem...
 * WHY    The command palette and the combobox both need a filterable, keyboard-driven list.
 * TOPIC  Compound components; the combobox/listbox ARIA pattern (handled by cmdk).
 * HOW    cmdk manages filtering, the active item and ARIA (`role="listbox"`, `aria-activedescendant`).
 *        We add styles only.
 * TRADE-OFF  cmdk's fuzzy filter is simple; very large lists need our own virtualised filter.
 * SEE    apps/portal/src/shell/CommandPalette.tsx, packages/ui/src/components/combobox.tsx
 * SAY IT "cmdk handles the listbox ARIA and keyboard; we only add styles."
 */
import { Command as Cmdk } from 'cmdk';
import { Search } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

/** Root of a command list. @example <Command label="Commands">...</Command> */
export function Command({ className, ...props }: ComponentProps<typeof Cmdk>) {
  return (
    <Cmdk
      className={cn('flex size-full flex-col overflow-hidden rounded-md bg-surface text-surface-foreground', className)}
      {...props}
    />
  );
}

/** Search box of a command list. @example <CommandInput placeholder="Type a command" /> */
export function CommandInput({ className, ...props }: ComponentProps<typeof Cmdk.Input>) {
  return (
    <div className="flex items-center gap-2 border-b px-3">
      <Search className="size-4 shrink-0 opacity-60" aria-hidden />
      <Cmdk.Input
        className={cn(
          'flex h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground',
          className,
        )}
        {...props}
      />
    </div>
  );
}

/** Scrollable list of items. @example <CommandList>...</CommandList> */
export function CommandList({ className, ...props }: ComponentProps<typeof Cmdk.List>) {
  return <Cmdk.List className={cn('max-h-80 overflow-y-auto p-1', className)} {...props} />;
}

/** Shown when nothing matches. @example <CommandEmpty>No results</CommandEmpty> */
export function CommandEmpty(props: ComponentProps<typeof Cmdk.Empty>) {
  return <Cmdk.Empty className="py-6 text-center text-sm text-muted-foreground" {...props} />;
}

/** A labelled group of items. @example <CommandGroup heading="Go to">...</CommandGroup> */
export function CommandGroup({ className, ...props }: ComponentProps<typeof Cmdk.Group>) {
  return (
    <Cmdk.Group
      className={cn(
        'p-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** One selectable item. @example <CommandItem onSelect={go}>Customers</CommandItem> */
export function CommandItem({ className, ...props }: ComponentProps<typeof Cmdk.Item>) {
  return (
    <Cmdk.Item
      className={cn(
        'flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-[disabled=true]:opacity-50 data-[selected=true]:bg-muted [&_svg]:size-4',
        className,
      )}
      {...props}
    />
  );
}

/** A line between groups. @example <CommandSeparator /> */
export function CommandSeparator({ className, ...props }: ComponentProps<typeof Cmdk.Separator>) {
  return <Cmdk.Separator className={cn('-mx-1 h-px bg-border', className)} {...props} />;
}
