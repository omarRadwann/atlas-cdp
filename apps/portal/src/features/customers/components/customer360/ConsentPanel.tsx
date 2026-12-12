/**
 * WHAT   `ConsentPanel`: three switches (email, SMS, ads) that save at once with an optimistic
 *        update and roll back if the server refuses.
 * WHY    Consent is legal data: the screen must end up showing what the server stored. The
 *        optimistic update makes the switch feel instant; the rollback keeps the screen honest.
 * TOPIC  Optimistic UI; accessible switches (label + description); permission-aware controls.
 * HOW    Each switch reads its value from the cached customer. A click calls the mutation, which
 *        writes the new value into the cache first (the switch moves at once). If the request
 *        fails, the cache is restored and the switch moves back; a toast explains why.
 *        Roles without `customers:write` see disabled switches and a note.
 * TRADE-OFF  The switch is not disabled while saving, so a user can click twice; each click is
 *        its own mutation and the final refetch settles the true value.
 * SAY IT "The switch shows the cache; the mutation edits the cache first and the server second."
 * SEE    apps/portal/src/features/customers/hooks/useConsentMutation.ts
 */
import { Label, Switch } from '@atlas/ui';
import { useTranslation } from 'react-i18next';
import { useHasPermission } from '@/app/store/hooks.ts';
import { useConsentMutation } from '../../hooks/useConsentMutation.ts';
import { useCustomer } from '../../hooks/useCustomer.ts';
import { CONSENT_CHANNELS } from '../../lib/consent.ts';

/**
 * Consent switches for one customer.
 * @example <ConsentPanel customerId="cus_000042" />
 */
export function ConsentPanel({ customerId }: { customerId: string }) {
  const { t } = useTranslation('customers');
  const customer = useCustomer(customerId);
  const canWrite = useHasPermission('customers:write');
  const mutation = useConsentMutation(customerId);

  return (
    <div className="grid gap-3">
      {canWrite ? null : <p className="text-sm text-muted-foreground">{t('consent.readOnly')}</p>}
      <ul className="grid gap-3">
        {CONSENT_CHANNELS.map((channel) => {
          const id = `consent-${channel}`;
          return (
            <li key={channel} className="flex items-center justify-between gap-4">
              <div className="grid gap-0.5">
                <Label htmlFor={id}>{t(`consent.channels.${channel}`)}</Label>
                <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                  {t(`consent.hints.${channel}`)}
                </p>
              </div>
              <Switch
                id={id}
                aria-describedby={`${id}-hint`}
                checked={customer.consent[channel]}
                disabled={!canWrite}
                onCheckedChange={(value) => {
                  mutation.mutate({ channel, value });
                }}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
