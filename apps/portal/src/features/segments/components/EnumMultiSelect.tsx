/**
 * WHAT   `EnumMultiSelect`: a button that opens a list of checkboxes to pick several values.
 * WHY    Enum rules ("city is any of Dubai, Doha") need many values. The design system has a
 *        single-value Combobox but no multi-select yet (listed under "promote to packages/ui").
 * TOPIC  Composition of primitives (Popover + Checkbox); accessible grouping with fieldset/legend.
 * HOW    The trigger shows the chosen labels (or a placeholder). The popover holds a
 *        `<fieldset>` whose `<legend>` names the group, so each checkbox is read as
 *        "Dubai, checkbox, checked, Values for City". Toggling a box calls `onChange` with the
 *        new array, in the same order as the options.
 * TRADE-OFF  No search box: fine for up to ~20 options. A long list would need a filter input.
 * SAY IT "Build missing widgets from accessible primitives, then promote them to the design system."
 * SEE    packages/ui/src/components/popover.tsx, packages/ui/src/components/checkbox.tsx
 */
import { Button, Checkbox, Popover, PopoverContent, PopoverTrigger, cn } from '@atlas/ui';
import { ChevronsUpDown } from 'lucide-react';
import { useId } from 'react';

export interface MultiSelectOption {
  readonly value: string;
  readonly label: string;
}

export interface EnumMultiSelectProps {
  readonly options: readonly MultiSelectOption[];
  readonly value: readonly string[];
  readonly onChange: (next: readonly string[]) => void;
  /** Accessible name of the trigger and the group, e.g. "Values for City". */
  readonly label: string;
  readonly placeholder: string;
  readonly invalid?: boolean;
  readonly describedBy?: string | undefined;
  readonly triggerProps?: Record<`data-${string}`, string>;
}

/**
 * A multi-value picker.
 * @example
 * <EnumMultiSelect label="Values for City" placeholder="Choose values"
 *   options={[{ value: 'Dubai', label: 'Dubai' }]} value={['Dubai']} onChange={setCities} />
 */
export function EnumMultiSelect({
  options,
  value,
  onChange,
  label,
  placeholder,
  invalid = false,
  describedBy,
  triggerProps,
}: EnumMultiSelectProps) {
  const legendId = useId();
  const chosen = options.filter((option) => value.includes(option.value));
  const toggle = (optionValue: string, checked: boolean) => {
    const next = new Set(value);
    if (checked) next.add(optionValue);
    else next.delete(optionValue);
    // Keep the catalog order, so the summary text is stable.
    onChange(options.map((option) => option.value).filter((v) => next.has(v)));
  };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label={`${label}: ${chosen.length > 0 ? chosen.map((c) => c.label).join(', ') : placeholder}`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(
            'h-9 min-w-40 max-w-72 justify-between font-normal',
            chosen.length === 0 && 'text-muted-foreground',
            invalid && 'border-danger',
          )}
          {...triggerProps}
        >
          <span className="truncate">{chosen.length > 0 ? chosen.map((c) => c.label).join(', ') : placeholder}</span>
          <ChevronsUpDown className="opacity-60" aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2">
        <fieldset aria-labelledby={legendId} className="grid max-h-64 gap-1 overflow-y-auto">
          <legend id={legendId} className="mb-1 px-1 text-xs font-medium text-muted-foreground">
            {label}
          </legend>
          {options.map((option) => {
            const id = `${legendId}-${option.value}`;
            return (
              <div key={option.value} className="flex items-center gap-2 rounded-sm px-1 py-1 hover:bg-muted">
                <Checkbox
                  id={id}
                  checked={value.includes(option.value)}
                  onCheckedChange={(checked) => {
                    toggle(option.value, checked === true);
                  }}
                />
                <label htmlFor={id} className="flex-1 cursor-pointer text-sm">
                  {option.label}
                </label>
              </div>
            );
          })}
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}
