/**
 * WHAT   Two tag mutations: `useSaveTags` (one customer, waits for the server) and
 *        `useBulkTag` (many selected customers, one request).
 * WHY    Tags change what segments a customer falls into, so we show the saved truth, not a guess.
 *        This is the "pessimistic" style: compare it with the optimistic consent switches.
 * TOPIC  TanStack Query mutations; cache updates from the response; invalidation by key prefix.
 * HOW    `useSaveTags`: on success, write the returned customer straight into the detail cache
 *        (no extra request) and mark every list stale, because list rows show tags too.
 *        `useBulkTag`: on success, invalidate all lists and all details; the toast reports how
 *        many were updated and how many ids were unknown.
 * TRADE-OFF  Pessimistic updates feel slower (a spinner for a moment) but can never show a value
 *        that the server rejected. Optimistic updates feel instant but need rollback code.
 * SAY IT "Use the server's response to update the cache, and invalidate by prefix what you cannot update by hand."
 * SEE    apps/portal/src/features/customers/hooks/useConsentMutation.ts, apps/portal/src/features/customers/components/BulkTagDialog.tsx
 */
import type { BulkTagRequest } from '@atlas/domain/customers';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAppDispatch } from '@/app/store/hooks.ts';
import { addToast } from '@/app/store/notifications-slice.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { bulkTagCustomers, customerKeys, patchCustomer } from '../api.ts';
import { describeError } from '../lib/describe-error.ts';
import { formatters } from '../lib/format.ts';

/**
 * Saves the full tag list of one customer.
 * @example
 * const save = useSaveTags(id);
 * save.mutate(['vip', 'new']);
 */
export function useSaveTags(customerId: string) {
  const http = useHttpClient();
  const dispatch = useAppDispatch();
  const { t } = useTranslation('customers');

  return useMutation({
    mutationKey: [...customerKeys.detail(customerId), 'tags'],
    mutationFn: (tags: string[]) => patchCustomer(http, customerId, { tags }),
    onSuccess: async (customer, _tags, _result, { client }) => {
      // WHY setQueryData: the server already sent the new customer; refetching would be a wasted request.
      client.setQueryData(customerKeys.detail(customerId), customer);
      await client.invalidateQueries({ queryKey: customerKeys.lists() });
    },
    onError: (error) => {
      dispatch(addToast({ title: t('tags.failed'), description: describeError(t, error), tone: 'error' }));
    },
  });
}

/**
 * Adds tags to many customers at once.
 * @example
 * const bulk = useBulkTag();
 * bulk.mutate({ ids: selectedIds, tags: ['spring-sale'] }, { onSuccess: clearSelection });
 */
export function useBulkTag() {
  const http = useHttpClient();
  const dispatch = useAppDispatch();
  const { t, i18n } = useTranslation('customers');

  return useMutation({
    mutationFn: (request: BulkTagRequest) => bulkTagCustomers(http, request),
    onSuccess: async (result, _request, _onMutateResult, { client }) => {
      dispatch(
        addToast({
          title: t('bulk.done', { n: formatters(i18n.language).number(result.updated) }),
          ...(result.notFound.length > 0
            ? { description: t('bulk.notFound', { n: formatters(i18n.language).number(result.notFound.length) }) }
            : {}),
          tone: 'success',
        }),
      );
      // Rows in every list and every open profile may show these tags: refresh them all.
      await Promise.all([
        client.invalidateQueries({ queryKey: customerKeys.lists() }),
        client.invalidateQueries({ queryKey: customerKeys.details() }),
      ]);
    },
    onError: (error) => {
      dispatch(addToast({ title: t('bulk.failed'), description: describeError(t, error), tone: 'error' }));
    },
  });
}
