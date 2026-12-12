/**
 * WHAT   The value editors of the field-type registry: text, number (or range), date (or range,
 *        or "last N days"), enum (multi-select) and event (count + time window).
 * WHY    Each field type needs a different input, and each operator may need a different
 *        shape of value (one number vs a `[min, max]` pair).
 * TOPIC  Controlled inputs; narrowing a union by a literal (`operator === 'between'`);
 *        "adjust state during render" for a text box that holds an invalid draft.
 * HOW    Every editor gets ONE exact condition variant (`ConditionOf<'number'>`) and returns a
 *        new one through `onChange`. Narrowing on `operator` tells TS which value shape is
 *        allowed, so `{ ...condition, value: [min, max] }` is checked by the compiler.
 *        `NumberField` keeps the raw text locally, so "1." or "-" can be typed without being
 *        turned into a number too early.
 * TRADE-OFF  Native `<input type="date">` is accessible and localised for free, but looks
 *        different in each browser. A custom date picker would match the design but is a big
 *        accessibility job.
 * SAY IT "The editor narrows on the operator, so the compiler knows the exact value shape."
 * SEE    apps/portal/src/features/segments/field-registry.ts, packages/domain/src/segments/types.ts
 */
import type { ConditionOf } from '@atlas/domain/segments';
import { Input, cn } from '@atlas/ui';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import type { ValueEditorProps } from '../field-registry.ts';
import { useLocale } from '../hooks/useFieldCatalog.ts';
import { EnumMultiSelect } from './EnumMultiSelect.tsx';

type NumberFieldProps = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> & {
  readonly value: number;
  readonly onValue: (value: number) => void;
};

/**
 * A number input that tolerates half-typed text. An empty or broken text gives `NaN`, which
 * `validateSegment` reports as "Enter a valid number".
 * @example <NumberField aria-label="Minimum" value={5} onValue={setMin} />
 */
export function NumberField({ value, onValue, className, ...props }: NumberFieldProps) {
  const [text, setText] = useState(() => (Number.isNaN(value) ? '' : String(value)));
  const [lastValue, setLastValue] = useState(value);
  // "Adjust state during render": when the value changes from outside (undo, reset),
  // replace the draft text. Cheaper and safer than an effect that runs after paint.
  if (!Object.is(value, lastValue)) {
    setLastValue(value);
    const parsed = text.trim() === '' ? Number.NaN : Number(text);
    if (!Object.is(parsed, value)) setText(Number.isNaN(value) ? '' : String(value));
  }
  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      value={text}
      className={cn('w-28', className)}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        const parsed = next.trim() === '' ? Number.NaN : Number(next);
        setLastValue(parsed);
        onValue(parsed);
      }}
    />
  );
}

/** Text value; nothing for "is set" / "is empty". @example <StringValueEditor {...props} /> */
export function StringValueEditor({
  condition,
  fieldLabel,
  onChange,
  onCommit,
  invalid,
  describedBy,
}: ValueEditorProps<ConditionOf<'string'>>) {
  const { t } = useTranslation('segments');
  // `value === null` narrows to the isSet / isNotSet variants, which need no input.
  if (condition.value === null) return null;
  const textCondition = condition;
  return (
    <Input
      aria-label={t('value.value', { field: fieldLabel })}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className="w-48"
      value={textCondition.value}
      onBlur={onCommit}
      onChange={(event) => {
        onChange({ ...textCondition, value: event.target.value });
      }}
    />
  );
}

/** One number, or a min/max pair for "between". @example <NumberValueEditor {...props} /> */
export function NumberValueEditor({
  condition,
  fieldLabel,
  onChange,
  onCommit,
  invalid,
  describedBy,
}: ValueEditorProps<ConditionOf<'number'>>) {
  const { t } = useTranslation('segments');
  const common = { onBlur: onCommit, 'aria-invalid': invalid || undefined, 'aria-describedby': describedBy };
  if (condition.operator === 'between') {
    const [min, max] = condition.value;
    return (
      <span className="flex items-center gap-2">
        <NumberField
          {...common}
          aria-label={t('value.min', { field: fieldLabel })}
          value={min}
          onValue={(v) => {
            onChange({ ...condition, value: [v, max] });
          }}
        />
        <span className="text-sm text-muted-foreground">{t('value.and')}</span>
        <NumberField
          {...common}
          aria-label={t('value.max', { field: fieldLabel })}
          value={max}
          onValue={(v) => {
            onChange({ ...condition, value: [min, v] });
          }}
        />
      </span>
    );
  }
  return (
    <NumberField
      {...common}
      aria-label={t('value.value', { field: fieldLabel })}
      value={condition.value}
      onValue={(v) => {
        onChange({ ...condition, value: v });
      }}
    />
  );
}

/** A day, a day range, or a number of days. @example <DateValueEditor {...props} /> */
export function DateValueEditor({
  condition,
  fieldLabel,
  onChange,
  onCommit,
  invalid,
  describedBy,
}: ValueEditorProps<ConditionOf<'date'>>) {
  const { t } = useTranslation('segments');
  const common = { onBlur: onCommit, 'aria-invalid': invalid || undefined, 'aria-describedby': describedBy };
  switch (condition.operator) {
    case 'inLastDays':
    case 'notInLastDays':
      return (
        <span className="flex items-center gap-2">
          <NumberField
            {...common}
            aria-label={t('value.days', { field: fieldLabel })}
            value={condition.value}
            onValue={(v) => {
              onChange({ ...condition, value: v });
            }}
          />
          <span className="text-sm text-muted-foreground">{t('value.daysUnit')}</span>
        </span>
      );
    case 'between': {
      const [from, to] = condition.value;
      return (
        <span className="flex flex-wrap items-center gap-2">
          <Input
            {...common}
            type="date"
            className="w-40"
            aria-label={t('value.from', { field: fieldLabel })}
            value={from}
            onChange={(e) => {
              onChange({ ...condition, value: [e.target.value, to] });
            }}
          />
          <span className="text-sm text-muted-foreground">{t('value.and')}</span>
          <Input
            {...common}
            type="date"
            className="w-40"
            aria-label={t('value.to', { field: fieldLabel })}
            value={to}
            onChange={(e) => {
              onChange({ ...condition, value: [from, e.target.value] });
            }}
          />
        </span>
      );
    }
    case 'before':
    case 'after':
      return (
        <Input
          {...common}
          type="date"
          className="w-40"
          aria-label={t('value.value', { field: fieldLabel })}
          value={condition.value}
          onChange={(e) => {
            onChange({ ...condition, value: e.target.value });
          }}
        />
      );
  }
}

/** Several enum values. @example <EnumValueEditor {...props} /> */
export function EnumValueEditor({
  condition,
  field,
  fieldLabel,
  onChange,
  invalid,
  describedBy,
}: ValueEditorProps<ConditionOf<'enum'>>) {
  const { t } = useTranslation('segments');
  const locale = useLocale();
  const options = (field?.options ?? []).map((option) => ({ value: option.value, label: option.label[locale] }));
  return (
    <EnumMultiSelect
      label={t('value.chooseFor', { field: fieldLabel })}
      placeholder={t('value.choose')}
      options={options}
      value={condition.value}
      invalid={invalid}
      describedBy={describedBy}
      onChange={(next) => {
        onChange({ ...condition, value: next });
      }}
    />
  );
}

/** "at least [2] times in the last [30] days". @example <EventValueEditor {...props} /> */
export function EventValueEditor({
  condition,
  fieldLabel,
  onChange,
  onCommit,
  invalid,
  describedBy,
}: ValueEditorProps<ConditionOf<'event'>>) {
  const { t } = useTranslation('segments');
  const common = { onBlur: onCommit, 'aria-invalid': invalid || undefined, 'aria-describedby': describedBy };
  return (
    <span className="flex flex-wrap items-center gap-2">
      <NumberField
        {...common}
        className="w-20"
        aria-label={t('value.count', { field: fieldLabel })}
        value={condition.value}
        onValue={(v) => {
          onChange({ ...condition, value: v });
        }}
      />
      <span className="text-sm text-muted-foreground">{t('value.timesInLast')}</span>
      <NumberField
        {...common}
        className="w-20"
        aria-label={t('value.window', { field: fieldLabel })}
        value={condition.withinDays}
        onValue={(v) => {
          onChange({ ...condition, withinDays: v });
        }}
      />
      <span className="text-sm text-muted-foreground">{t('value.daysUnit')}</span>
    </span>
  );
}
