/**
 * WHAT   `FormField`: label + control + hint + error, wired together with ids.
 * WHY    Screen readers need the control linked to its label, hint and error
 *        (`htmlFor`, `aria-describedby`, `aria-invalid`). Doing this by hand is error-prone.
 * TOPIC  Render props; accessible forms; `useId`.
 * HOW    FormField creates stable ids with `useId` and calls `children` with the props the
 *        control needs. The caller spreads them onto any control (Input, Select trigger...).
 *        The error has `role="alert"` so it is announced when it appears.
 * TRADE-OFF  A render prop is a little noisier than cloning the child, but it is explicit and typed.
 * SAY IT "The field owns the ids; the control just spreads the ARIA props it is given."
 * SEE    learn/patterns/compound-components
 */
import { useId, type ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { Label } from './label.tsx';

export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  'aria-required'?: true;
}

export interface FormFieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | undefined;
  required?: boolean;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * A labelled form field with hint and error text.
 * @example
 * <FormField label="Name" error={errors.name?.message}>
 *   {(p) => <Input {...p} {...register('name')} />}
 * </FormField>
 */
export function FormField({ label, hint, error, required = false, className, children }: FormFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');
  const control: FieldControlProps = {
    id,
    ...(describedBy ? { 'aria-describedby': describedBy } : {}),
    ...(error ? { 'aria-invalid': true as const } : {}),
    ...(required ? { 'aria-required': true as const } : {}),
  };
  return (
    <div className={cn('grid gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span aria-hidden className="text-danger">
            {' '}
            *
          </span>
        ) : null}
      </Label>
      {children(control)}
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
