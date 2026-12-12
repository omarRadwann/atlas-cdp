/**
 * WHAT   `ScheduleField`: edits a `SegmentSchedule` (manual | daily at hour | weekly on day at hour).
 * WHY    The schedule is a discriminated union: the fields that exist depend on `kind`.
 *        A custom controlled field keeps the union valid at every keystroke.
 * TOPIC  Controlled custom inputs for react-hook-form (`Controller`); discriminated unions in forms.
 * HOW    Choosing a kind builds a complete new object for that kind (keeping the hour if there
 *        was one), so the form never holds `{ kind: 'manual', weekday: 3 }`.
 * TRADE-OFF  Three flat fields (kind, hour, weekday) would be easier to `register`, but then
 *        invalid combinations exist in the form state and must be cleaned before submit.
 * SAY IT "Keep union-shaped form values valid by replacing the whole object when the tag changes."
 * SEE    packages/domain/src/segments/schema.ts (SegmentScheduleSchema), apps/portal/src/features/segments/routes/SegmentWizardRoute.tsx
 */
import type { SegmentSchedule } from '@atlas/domain/segments';
import { Label, RadioGroup, RadioGroupItem, Select } from '@atlas/ui';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

export interface ScheduleFieldProps {
  readonly value: SegmentSchedule;
  readonly onChange: (next: SegmentSchedule) => void;
}

const HOURS = Array.from({ length: 24 }, (_, h) => h);
const DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/**
 * The schedule editor.
 * @example <Controller name="schedule" control={control} render={({ field }) => <ScheduleField value={field.value} onChange={field.onChange} />} />
 */
export function ScheduleField({ value, onChange }: ScheduleFieldProps) {
  const { t } = useTranslation('segments');
  const id = useId();
  const hour = value.kind === 'manual' ? 4 : value.hourUtc;
  const hourOptions = HOURS.map((h) => ({ value: String(h), label: `${String(h).padStart(2, '0')}:00` }));

  return (
    <fieldset className="grid gap-3">
      <legend className="mb-2 text-sm font-medium">{t('wizard.scheduleLabel')}</legend>
      <RadioGroup
        value={value.kind}
        onValueChange={(kind) => {
          if (kind === 'manual') onChange({ kind: 'manual' });
          else if (kind === 'daily') onChange({ kind: 'daily', hourUtc: hour });
          else if (kind === 'weekly') onChange({ kind: 'weekly', weekday: 1, hourUtc: hour });
        }}
        className="grid gap-2"
      >
        {(['manual', 'daily', 'weekly'] as const).map((kind) => (
          <div key={kind} className="flex items-center gap-2">
            <RadioGroupItem id={`${id}-${kind}`} value={kind} />
            <Label htmlFor={`${id}-${kind}`} className="font-normal">
              {t(`wizard.schedule.${kind}`)}
            </Label>
          </div>
        ))}
      </RadioGroup>
      {value.kind === 'manual' ? null : (
        <div className="flex flex-wrap gap-4">
          {value.kind === 'weekly' ? (
            <div className="grid w-44 gap-1.5">
              <Label htmlFor={`${id}-day`}>{t('wizard.weekday')}</Label>
              <Select<string>
                id={`${id}-day`}
                value={String(value.weekday)}
                options={DAYS.map((d) => ({ value: String(d), label: t(`wizard.weekdays.${String(d)}`) }))}
                onValueChange={(day) => {
                  onChange({ ...value, weekday: Number(day) });
                }}
              />
            </div>
          ) : null}
          <div className="grid w-32 gap-1.5">
            <Label htmlFor={`${id}-hour`}>{t('wizard.hour')}</Label>
            <Select<string>
              id={`${id}-hour`}
              value={String(value.hourUtc)}
              options={hourOptions}
              onValueChange={(h) => {
                onChange({ ...value, hourUtc: Number(h) });
              }}
            />
          </div>
        </div>
      )}
    </fieldset>
  );
}
