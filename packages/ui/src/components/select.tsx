/**
 * WHAT   `Select`: a single-choice dropdown on Radix Select, with a simple options API.
 * WHY    Native <select> cannot be styled well; a custom one must still behave like a listbox
 *        (typeahead, arrow keys, Escape, screen reader roles).
 * TOPIC  Radix primitives; generic components (`Select<V extends string>`).
 * HOW    Takes `options: { value, label }[]`. The value type is generic, so
 *        `<Select<Tier> ...>` only accepts tier values in `onValueChange`.
 *        The list renders in a portal so it is never clipped by an overflow container.
 * TRADE-OFF  The simple `options` API cannot show groups; use the Radix parts for that.
 * SAY IT "A generic value type makes onValueChange return the exact union, not just string."
 * SEE    learn/typescript/generic-components
 */
import { Check, ChevronDown } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
import { cn } from '../lib/cn.ts';

export interface SelectOption<V extends string> {
  value: V;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<V extends string> {
  options: readonly SelectOption<V>[];
  value?: V | undefined;
  defaultValue?: V;
  onValueChange?: (value: V) => void;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

/**
 * A styled single-select.
 * @example
 * <Select<'en' | 'ar'> aria-label="Language" value={lang} onValueChange={setLang}
 *   options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} />
 */
export function Select<V extends string>({
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  disabled,
  className,
  ...triggerProps
}: SelectProps<V>) {
  const handleChange = (next: string) => {
    // WHY find instead of a cast: Radix gives back a string; we return the typed option value.
    const option = options.find((o) => o.value === next);
    if (option) onValueChange?.(option.value);
  };
  return (
    <RadixSelect.Root
      {...(value === undefined ? {} : { value })}
      {...(defaultValue === undefined ? {} : { defaultValue })}
      {...(disabled === undefined ? {} : { disabled })}
      onValueChange={handleChange}
    >
      <RadixSelect.Trigger
        className={cn(
          'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-sm shadow-sm disabled:opacity-50 aria-invalid:border-danger data-placeholder:text-muted-foreground',
          className,
        )}
        {...triggerProps}
      >
        <RadixSelect.Value {...(placeholder === undefined ? {} : { placeholder })} />
        <RadixSelect.Icon>
          <ChevronDown className="size-4 opacity-60" aria-hidden />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={4}
          className="z-(--z-dropdown) max-h-72 min-w-(--radix-select-trigger-width) overflow-hidden rounded-md border bg-surface text-surface-foreground shadow-md"
        >
          <RadixSelect.Viewport className="p-1">
            {options.map((option) => (
              <RadixSelect.Item
                key={option.value}
                value={option.value}
                {...(option.disabled === undefined ? {} : { disabled: option.disabled })}
                className="relative flex cursor-default select-none items-center rounded-sm py-1.5 ps-7 pe-2 text-sm outline-none data-disabled:opacity-50 data-highlighted:bg-muted"
              >
                <RadixSelect.ItemIndicator className="absolute start-2">
                  <Check className="size-4" aria-hidden />
                </RadixSelect.ItemIndicator>
                <RadixSelect.ItemText>{option.label}</RadixSelect.ItemText>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
