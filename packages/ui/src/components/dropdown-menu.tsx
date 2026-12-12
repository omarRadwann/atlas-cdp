/**
 * WHAT   `DropdownMenu`: a menu of actions (Radix DropdownMenu).
 * WHY    Menus need `role="menu"`, arrow keys, typeahead and focus return. Radix provides them.
 * TOPIC  Compound components; the ARIA menu pattern.
 * HOW    Re-export Radix parts with styles. Items call `onSelect`, not `onClick`, so keyboard
 *        selection (Enter, Space) works the same as a click.
 * SEE    apps/portal/src/shell/SettingsMenus.tsx
 * TRADE-OFF  Menus are for actions; for choosing a value, a Select is the better pattern.
 * SAY IT "Use onSelect for menu items so the keyboard and the mouse behave the same."
 */
import { Check } from 'lucide-react';
import { DropdownMenu as RadixMenu } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const DropdownMenu = RadixMenu.Root;
export const DropdownMenuTrigger = RadixMenu.Trigger;
export const DropdownMenuGroup = RadixMenu.Group;
export const DropdownMenuRadioGroup = RadixMenu.RadioGroup;

/** The floating menu. @example <DropdownMenuContent align="end">...</DropdownMenuContent> */
export function DropdownMenuContent({ className, sideOffset = 4, ...props }: ComponentProps<typeof RadixMenu.Content>) {
  return (
    <RadixMenu.Portal>
      <RadixMenu.Content
        sideOffset={sideOffset}
        className={cn(
          'z-(--z-dropdown) min-w-40 rounded-md border bg-surface p-1 text-surface-foreground shadow-md',
          className,
        )}
        {...props}
      />
    </RadixMenu.Portal>
  );
}

const itemClasses =
  'relative flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none data-disabled:opacity-50 data-highlighted:bg-muted [&_svg]:size-4';

/** A menu action. @example <DropdownMenuItem onSelect={signOut}>Sign out</DropdownMenuItem> */
export function DropdownMenuItem({ className, ...props }: ComponentProps<typeof RadixMenu.Item>) {
  return <RadixMenu.Item className={cn(itemClasses, className)} {...props} />;
}

/** A choice inside a DropdownMenuRadioGroup. @example <DropdownMenuRadioItem value="dark">Dark</DropdownMenuRadioItem> */
export function DropdownMenuRadioItem({ className, children, ...props }: ComponentProps<typeof RadixMenu.RadioItem>) {
  return (
    <RadixMenu.RadioItem className={cn(itemClasses, 'ps-8', className)} {...props}>
      <RadixMenu.ItemIndicator className="absolute start-2">
        <Check aria-hidden />
      </RadixMenu.ItemIndicator>
      {children}
    </RadixMenu.RadioItem>
  );
}

/** A group heading. @example <DropdownMenuLabel>Theme</DropdownMenuLabel> */
export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof RadixMenu.Label>) {
  return (
    <RadixMenu.Label className={cn('px-2 py-1.5 text-xs font-medium text-muted-foreground', className)} {...props} />
  );
}

/** A line between groups. @example <DropdownMenuSeparator /> */
export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof RadixMenu.Separator>) {
  return <RadixMenu.Separator className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;
}
