/**
 * WHAT   A form generated from a zod object schema: one input per field, validated by the schema.
 * WHY    Each of the 15 node kinds has its own settings. One generic form replaces 15 hand-made
 *        ones, and it can never disagree with the schema the server also checks.
 * TOPIC  Dynamic forms; react-hook-form (uncontrolled inputs, `Controller` for custom widgets);
 *        `zodResolver`; committing only valid values.
 * HOW    - `describeFields(schema)` lists the fields (text, url, number, integer, boolean,
 *          choice, list of text).
 *        - react-hook-form keeps the inputs uncontrolled: typing does not re-render the form per
 *          key press. `zodResolver(schema)` validates on change and fills `errors`.
 *        - `watch(callback)` sees every change; when the whole object passes the schema, we send
 *          it to the store (`onCommit`). Invalid values stay in the form with an error message
 *          and never reach the canvas.
 *        - The parent remounts the form (a `key`) when the values change from OUTSIDE (undo,
 *          another node), because `defaultValues` are only read on mount.
 * TRADE-OFF  We commit on every valid change (merged into one undo step per field by the
 *        history's coalescing). An "Apply" button would be fewer commits but one more click.
 * SAY IT "The form is described by the schema, validated by the schema, and only valid data leaves it."
 * SEE    apps/portal/src/features/pipelines/model/schema-fields.ts, apps/portal/src/features/pipelines/components/ConfigPanel.tsx
 */
import { zodResolver } from '@hookform/resolvers/zod';
import { FormField, Input, Select, Switch } from '@atlas/ui';
import { useEffect, useState, type ComponentProps } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { describeFields, parseList, type FieldDescriptor } from '../model/schema-fields.ts';

export interface SchemaFormProps {
  readonly schema: z.ZodObject;
  readonly value: Record<string, unknown>;
  /** Called with a value that passed the schema. */
  readonly onCommit: (value: Record<string, unknown>) => void;
  readonly disabled?: boolean;
}

/** A text input for a list of strings ("email, phone"). Keeps its own text so typing a comma works. */
function ListInput({
  value,
  onChange,
  ...rest
}: { value: unknown; onChange: (next: string[]) => void } & Omit<ComponentProps<'input'>, 'value' | 'onChange'>) {
  const [text, setText] = useState(() => (Array.isArray(value) ? value.join(', ') : ''));
  return (
    <Input
      {...rest}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        onChange(parseList(event.target.value));
      }}
    />
  );
}

/**
 * Renders and validates a node's settings.
 * @example
 * <SchemaForm key={nodeId} schema={spec.configSchema} value={data.config} onCommit={(c) => update(nodeId, { config: c })} />
 */
export function SchemaForm({ schema, value, onCommit, disabled = false }: SchemaFormProps) {
  const { t } = useTranslation('pipelines');
  const fields = describeFields(schema);
  const {
    register,
    control,
    watch,
    formState: { errors },
  } = useForm({
    defaultValues: value,
    resolver: zodResolver(schema),
    mode: 'onChange',
  });

  useEffect(() => {
    // watch(callback) subscribes without re-rendering the form on each key press.
    const subscription = watch((values) => {
      const parsed = schema.safeParse(values);
      if (parsed.success) onCommit(parsed.data);
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [watch, schema, onCommit]);

  const label = (field: FieldDescriptor) => t(`fields.${field.name}`, { defaultValue: field.name });
  // PITFALL: zod messages are English only. We translate by the issue code instead
  // (RHF puts the zod issue code in `type`), so the Arabic UI shows Arabic errors.
  const errorOf = (name: string): string | undefined => {
    const fieldError = errors[name];
    if (!fieldError) return undefined;
    const code = typeof fieldError.type === 'string' ? fieldError.type : 'invalid';
    return t(`form.errors.${code}`, { defaultValue: t('form.errors.invalid') });
  };

  return (
    <form
      className="grid gap-3"
      noValidate
      onSubmit={(event) => {
        // Every change is already committed; Enter must not reload the page.
        event.preventDefault();
      }}
    >
      {fields.map((field) => {
        const error = errorOf(field.name);
        switch (field.type) {
          case 'text':
          case 'url':
            return (
              <FormField key={field.name} label={label(field)} error={error}>
                {(control) => (
                  <Input
                    {...control}
                    type={field.type === 'url' ? 'url' : 'text'}
                    disabled={disabled}
                    {...(field.type === 'text' && field.maxLength !== null ? { maxLength: field.maxLength } : {})}
                    {...register(field.name)}
                  />
                )}
              </FormField>
            );
          case 'number':
          case 'integer':
            return (
              <FormField
                key={field.name}
                label={label(field)}
                error={error}
                hint={
                  field.min !== null && field.max !== null
                    ? t('form.range', { min: field.min, max: field.max })
                    : undefined
                }
              >
                {(control) => (
                  <Input
                    {...control}
                    type="number"
                    inputMode={field.type === 'integer' ? 'numeric' : 'decimal'}
                    step={field.type === 'integer' ? 1 : 'any'}
                    disabled={disabled}
                    {...(field.min === null ? {} : { min: field.min })}
                    {...(field.max === null ? {} : { max: field.max })}
                    // valueAsNumber: the schema expects a number, not the string the input holds.
                    {...register(field.name, { valueAsNumber: true })}
                  />
                )}
              </FormField>
            );
          case 'boolean':
            return (
              <Controller
                key={field.name}
                name={field.name}
                control={control}
                render={({ field: controlled }) => (
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor={`field-${field.name}`} className="text-sm font-medium">
                      {label(field)}
                    </label>
                    <Switch
                      id={`field-${field.name}`}
                      checked={controlled.value === true}
                      onCheckedChange={controlled.onChange}
                      disabled={disabled}
                    />
                  </div>
                )}
              />
            );
          case 'choice':
            return (
              <Controller
                key={field.name}
                name={field.name}
                control={control}
                render={({ field: controlled }) => (
                  <FormField label={label(field)} error={error}>
                    {(control) => (
                      <Select
                        {...control}
                        value={typeof controlled.value === 'string' ? controlled.value : undefined}
                        onValueChange={controlled.onChange}
                        disabled={disabled}
                        options={field.options.map((option) => ({
                          value: option,
                          label: t(`options.${option}`, { defaultValue: option }),
                        }))}
                      />
                    )}
                  </FormField>
                )}
              />
            );
          case 'string-list':
            return (
              <Controller
                key={field.name}
                name={field.name}
                control={control}
                render={({ field: controlled }) => (
                  <FormField label={label(field)} error={error} hint={t('form.listHint')}>
                    {(control) => (
                      <ListInput
                        {...control}
                        value={controlled.value}
                        onChange={controlled.onChange}
                        disabled={disabled}
                      />
                    )}
                  </FormField>
                )}
              />
            );
        }
      })}
    </form>
  );
}
