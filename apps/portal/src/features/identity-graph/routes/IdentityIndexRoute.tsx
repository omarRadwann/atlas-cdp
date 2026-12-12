/**
 * WHAT   The start page of the identity graph: type a customer id (or pick an example) to
 *        open that person's neighbourhood.
 * WHY    The explorer always starts from one person; a CDP user usually arrives from a
 *        customer profile, but the page must also work on its own.
 * TOPIC  A small uncontrolled form with validation on submit; `useNavigate`; accessible
 *        error messages (`aria-invalid`, `aria-describedby`).
 * HOW    On submit, read the field with FormData, check the `cus_000000` shape, and either
 *        show an error or navigate to `/identity/<id>`.
 * TRADE-OFF  No react-hook-form for one field: an uncontrolled input plus FormData is
 *        enough and renders nothing per keystroke.
 * SAY IT "For one field, an uncontrolled input and FormData beat a form library."
 * SEE    apps/portal/src/features/identity-graph/routes/NeighbourhoodRoute.tsx
 */
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from '@atlas/ui';
import { useId, useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

const CUSTOMER_ID = /^cus_\d{6}$/;
/** Customers whose graphs show shared devices (invented data, picked for the demo). */
const EXAMPLES = ['cus_000001', 'cus_000004', 'cus_000007', 'cus_000028'] as const;

/** Customer picker page. @example <Component /> */
export function Component() {
  const { t } = useTranslation('identity-graph');
  const navigate = useNavigate();
  const inputId = useId();
  const errorId = useId();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('customerId');
    const id = typeof value === 'string' ? value.trim() : '';
    if (!CUSTOMER_ID.test(id)) {
      setError(t('picker.invalid'));
      return;
    }
    setError(null);
    void navigate(`/identity/${id}`);
  };

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle as="h2">{t('picker.title')}</CardTitle>
        <CardDescription>{t('picker.description')}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <form noValidate onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
          <div className="grid min-w-56 flex-1 gap-1">
            <Label htmlFor={inputId}>{t('picker.label')}</Label>
            <Input
              id={inputId}
              name="customerId"
              placeholder="cus_000001"
              autoComplete="off"
              dir="ltr"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
          <Button type="submit">{t('picker.open')}</Button>
        </form>
        {error ? (
          <p id={errorId} role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <div className="grid gap-2">
          <p className="text-sm text-muted-foreground">{t('picker.examples')}</p>
          <ul className="flex flex-wrap gap-2">
            {EXAMPLES.map((id) => (
              <li key={id}>
                <Link
                  to={`/identity/${id}`}
                  className="rounded-md border px-2 py-1 font-mono text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {id}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
