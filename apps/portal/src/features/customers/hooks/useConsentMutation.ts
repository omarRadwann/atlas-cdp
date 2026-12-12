/**
 * WHAT   `useConsentMutation`: flips one consent switch (email, SMS, ads) with an OPTIMISTIC
 *        update and an automatic ROLLBACK if the server says no.
 * WHY    A switch must react at once. Waiting 150-600 ms for the server makes the UI feel broken.
 *        But if the save fails, the switch must go back, or the screen lies to the user.
 * TOPIC  Optimistic updates with TanStack Query: onMutate / onError / onSettled; cancelQueries;
 *        snapshot and rollback.
 * HOW    1. onMutate: cancel in-flight reads of this customer (so an old response cannot land on
 *           top of our change), take a snapshot of the cached customer, write the new value.
 *        2. onError: put the snapshot back and show a toast that says what failed.
 *        3. onSettled: refetch the customer, so the cache ends with the server's truth either way.
 *        The snapshot is returned from onMutate; TanStack passes it to onError as `onMutateResult`.
 * TRADE-OFF  Optimistic UI is more code and can briefly show a value that is later undone. The
 *        tags panel uses the simpler "wait for the server" style, so the reader can compare both.
 *        With fast repeated clicks, each mutation's rollback restores ITS snapshot; onSettled's
 *        refetch is what finally makes the screen correct.
 * SAY IT "Cancel, snapshot, write; on error roll back; on settle refetch."
 * SEE    apps/portal/src/features/customers/components/customer360/ConsentPanel.tsx, learn/state/optimistic-updates
 */
import type { Consent, Customer } from '@atlas/domain';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAppDispatch } from '@/app/store/hooks.ts';
import { addToast } from '@/app/store/notifications-slice.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { customerKeys, patchCustomer } from '../api.ts';
import { describeError } from '../lib/describe-error.ts';

export type ConsentChannel = keyof Consent;

export interface ConsentChange {
  channel: ConsentChannel;
  value: boolean;
}

/**
 * Mutation that saves one consent switch optimistically.
 * @example
 * const mutation = useConsentMutation(customer.id);
 * mutation.mutate({ channel: 'sms', value: true });
 */
export function useConsentMutation(customerId: string) {
  const http = useHttpClient();
  const dispatch = useAppDispatch();
  const { t } = useTranslation('customers');
  const key = customerKeys.detail(customerId);

  return useMutation({
    mutationKey: [...key, 'consent'],
    mutationFn: ({ channel, value }: ConsentChange) =>
      patchCustomer(http, customerId, { consent: { [channel]: value } }),

    onMutate: async ({ channel, value }, { client }) => {
      // PITFALL: `exact: true`. Without it the prefix also matches the events and activity
      // queries under this key, and we would cancel them for no reason.
      await client.cancelQueries({ queryKey: key, exact: true });
      const previous = client.getQueryData<Customer>(key);
      client.setQueryData<Customer>(key, (old) =>
        old ? { ...old, consent: { ...old.consent, [channel]: value } } : old,
      );
      return { previous };
    },

    onError: (error, { channel }, onMutateResult, { client }) => {
      // Roll back to the snapshot taken before this change.
      if (onMutateResult?.previous) client.setQueryData(key, onMutateResult.previous);
      dispatch(
        addToast({
          title: t('consent.failed', { channel: t(`consent.channels.${channel}`) }),
          description: describeError(t, error),
          tone: 'error',
        }),
      );
    },

    onSettled: (_data, _error, _variables, _onMutateResult, { client }) =>
      // Returning the promise keeps the mutation "pending" until the refetch is done.
      client.invalidateQueries({ queryKey: key, exact: true }),
  });
}
