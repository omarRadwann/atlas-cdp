/**
 * WHAT   `Combobox`: a searchable single-select (Popover + cmdk list).
 * WHY    A Select with 50 fields (segment builder) is slow to scan; typing to filter is faster.
 * TOPIC  Composition of primitives; the combobox pattern; generic components.
 * HOW    A button shows the current label and opens a popover with a cmdk list.
 *        Choosing an item calls `onValueChange` with the typed value and closes the popover.
 *        `open` is local state: it is UI-only, so it stays close to where it is used.
 * TRADE-OFF  Built from two libraries instead of one bespoke widget; less control over details.
 * SAY IT "Compose small accessible primitives instead of writing a combobox from scratch."
 * SEE    packages/ui/src/components/command.tsx, packages/ui/src/components/popover.tsx
 */
import { Check, ChevronsUpDown } from 'lucide-react';
import { useState } from 'react';
import { cn } from '../lib/cn.ts';
import { Button } from './button.tsx';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from './command.tsx';
import { Popover, PopoverContent, PopoverTrigger } from './popover.tsx';
import type { SelectOption } from './select.tsx';

export interface ComboboxProps<V extends string> {
  options: readonly SelectOption<V>[];
  value: V | null;
  onValueChange: (value: V) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  id?: string;
  className?: string;
  'aria-label'?: string;
}

/**
 * A searchable select.
 * @example
 * <Combobox aria-label="Field" options={fields} value={field} onValueChange={setField} />
 */
export function Combobox<V extends string>({
  options,
  value,
  onValueChange,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyText = 'No results',
  className,
  ...triggerProps
}: ComboboxProps<V>) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn('w-full justify-between font-normal', !selected && 'text-muted-foreground', className)}
          {...triggerProps}
        >
          {selected?.label ?? placeholder}
          <ChevronsUpDown className="opacity-60" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) p-0">
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {options.map((option) => (
              <CommandItem
                key={option.value}
                value={option.label}
                {...(option.disabled === undefined ? {} : { disabled: option.disabled })}
                onSelect={() => {
                  onValueChange(option.value);
                  setOpen(false);
                }}
              >
                <Check className={cn(option.value === value ? 'opacity-100' : 'opacity-0')} aria-hidden />
                {option.label}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
