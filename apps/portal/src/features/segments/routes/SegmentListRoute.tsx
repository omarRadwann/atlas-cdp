/**
 * WHAT   Route `/segments`: the list of saved segments with search, status, size and owner,
 *        plus duplicate and delete with optimistic updates.
 * WHY    It is the entry point of the feature and shows the classic server-state patterns:
 *        URL state for search, optimistic writes with rollback, and prefetch on intent.
 * TOPIC  TanStack Query optimistic updates (`onMutate` / `onError` rollback / `onSettled`
 *        invalidate); URL search params; `useDeferredValue`; prefetch on hover and focus.
 * HOW    - Search text lives in `?q=` (shareable, survives reload). `useDeferredValue` lets the
 *          input stay responsive while the list query catches up.
 *        - Delete: remove the row from every cached list at once, remember the old lists,
 *          put them back if the server fails, and refetch either way.
 *        - Duplicate: insert a "Saving…" row at once, then fetch the full segment and POST a copy.
 *        - Hovering or focusing a name prefetches that segment, so the editor opens instantly.
 * TRADE-OFF  Optimistic UI feels instant but can briefly show something the server rejects;
 *        the rollback and a toast make that visible. A plain table (not the virtualised
 *        DataTable) is enough: there are tens of segments, not thousands.
 * SAY IT "Optimistic updates are: snapshot, change the cache, roll back on error, refetch on settle."
 * SEE    apps/portal/src/features/segments/api.ts, learn/state/optimistic-updates
 */
import { makeSegmentId } from '@atlas/domain';
import type { SegmentList, SegmentSummary } from '@atlas/domain/segments';
import { Badge, Button, EmptyState, ErrorState, IconButton, Input, Label, Skeleton } from '@atlas/ui';
import { keepPreviousData, noop, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { useDeferredValue, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { addToast } from '@/app/store/notifications-slice.ts';
import { useAppDispatch, useAppSelector, useFlag, useHasPermission } from '@/app/store/hooks.ts';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { createSegment, deleteSegment, segmentDetailQuery, segmentKeys, segmentListQuery } from '../api.ts';
import { DeleteDialog } from '../components/dialogs.tsx';
import { useLocale } from '../hooks/useFieldCatalog.ts';
import { dateTimeFormat, numberFormat } from '@/shared/lib/intl.ts';

const TEMP_PREFIX = 'seg_tmp_';
const STATUS_TONE = { active: 'success', draft: 'neutral', archived: 'outline' } as const;

/** The segment list page. @example { index: true, lazy: () => import('./routes/SegmentListRoute.tsx') } */
export function Component() {
  const { t, i18n } = useTranslation('segments');
  const locale = useLocale();
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  const canWrite = useHasPermission('segments:write');
  const wizardOn = useFlag('segment-wizard');
  const userName = useAppSelector((state) => state.session.user?.name ?? '');
  const searchId = useId();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  // The input shows `q` at once; the list query follows at lower priority.
  const deferredQ = useDeferredValue(q);
  const [pendingDelete, setPendingDelete] = useState<SegmentSummary | null>(null);

  const list = useQuery({ ...segmentListQuery(http, { q: deferredQ }), placeholderData: keepPreviousData });

  /** Applies `change` to every cached list and returns the old lists for rollback. */
  const patchLists = async (change: (items: SegmentSummary[]) => SegmentSummary[]) => {
    // PITFALL: an in-flight refetch could land after our edit and overwrite it; cancel first.
    await queryClient.cancelQueries({ queryKey: segmentKeys.lists() });
    const previous = queryClient.getQueriesData<SegmentList>({ queryKey: segmentKeys.lists() });
    queryClient.setQueriesData<SegmentList>({ queryKey: segmentKeys.lists() }, (old) =>
      old ? { items: change(old.items) } : old,
    );
    return { previous };
  };
  const rollback = (
    context: { previous: [readonly unknown[], SegmentList | undefined][] } | undefined,
    error: unknown,
  ) => {
    for (const [key, data] of context?.previous ?? []) queryClient.setQueryData(key, data);
    const apiError = toApiError(error);
    const description = apiError.kind === 'aborted' ? '' : apiError.message;
    dispatch(addToast({ title: t('list.actionFailed'), description, tone: 'error' }));
  };

  const remove = useMutation({
    mutationFn: (segment: SegmentSummary) => deleteSegment(http, segment.id),
    onMutate: (segment) => patchLists((items) => items.filter((item) => item.id !== segment.id)),
    onError: (error, _segment, context) => {
      rollback(context, error);
    },
    onSuccess: () => {
      dispatch(addToast({ title: t('list.deleted'), tone: 'success' }));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: segmentKeys.lists() }),
  });

  const duplicate = useMutation({
    mutationFn: async (segment: SegmentSummary) => {
      // The list row has no rule tree; fetch the full segment (often already prefetched).
      const full = await queryClient.query(segmentDetailQuery(http, segment.id));
      return createSegment(http, {
        name: t('list.copyName', { name: full.name }).slice(0, 80),
        description: full.description,
        status: 'draft',
        schedule: full.schedule,
        root: full.root,
      });
    },
    onMutate: (segment) => {
      const now = new Date().toISOString();
      const temp: SegmentSummary = {
        ...segment,
        id: makeSegmentId(`${TEMP_PREFIX}${String(Date.now())}`),
        name: t('list.copyName', { name: segment.name }),
        status: 'draft',
        owner: userName,
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      return patchLists((items) => [temp, ...items]);
    },
    onError: (error, _segment, context) => {
      rollback(context, error);
    },
    onSuccess: () => {
      dispatch(addToast({ title: t('list.duplicated'), tone: 'success' }));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: segmentKeys.lists() }),
  });

  const countFormat = numberFormat(i18n.language);
  const dateFormat = dateTimeFormat(i18n.language, { dateStyle: 'medium' });
  const prefetch = (id: string) => {
    void queryClient.query(segmentDetailQuery(http, id)).catch(noop);
  };

  let content;
  if (list.isPending) {
    content = (
      <div className="grid gap-2" aria-busy="true">
        {[0, 1, 2].map((n) => (
          <Skeleton key={n} className="h-12 w-full" />
        ))}
      </div>
    );
  } else if (list.isError) {
    content = (
      <ErrorState
        title={t('list.errorTitle')}
        description={list.error.message}
        onRetry={() => void list.refetch()}
        retryLabel={t('errors.retry', { ns: 'common' })}
      />
    );
  } else if (list.data.items.length === 0) {
    content = deferredQ ? (
      <EmptyState title={t('list.noResultsTitle', { q: deferredQ })} description={t('list.noResultsDescription')} />
    ) : (
      <EmptyState title={t('list.emptyTitle')} description={t('list.emptyDescription')} />
    );
  } else {
    content = (
      <div className="overflow-x-auto rounded-lg border" aria-busy={list.isPlaceholderData}>
        <table className="w-full text-sm">
          <caption className="sr-only">{t('list.caption')}</caption>
          <thead className="bg-muted text-start text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="p-3 text-start font-medium">
                {t('list.columns.name')}
              </th>
              <th scope="col" className="p-3 text-start font-medium">
                {t('list.columns.status')}
              </th>
              <th scope="col" className="p-3 text-end font-medium">
                {t('list.columns.size')}
              </th>
              <th scope="col" className="p-3 text-start font-medium">
                {t('list.columns.owner')}
              </th>
              <th scope="col" className="p-3 text-start font-medium">
                {t('list.columns.updated')}
              </th>
              {canWrite ? (
                <th scope="col" className="p-3 text-end font-medium">
                  {t('list.columns.actions')}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {list.data.items.map((segment) => {
              const pending = segment.id.startsWith(TEMP_PREFIX);
              return (
                <tr key={segment.id} className="border-t align-top" aria-busy={pending || undefined}>
                  <td className="max-w-md p-3">
                    {pending ? (
                      <span className="font-medium">{segment.name}</span>
                    ) : (
                      <Link
                        to={`/segments/${segment.id}`}
                        className="font-medium text-primary hover:underline"
                        onMouseEnter={() => {
                          prefetch(segment.id);
                        }}
                        onFocus={() => {
                          prefetch(segment.id);
                        }}
                      >
                        {segment.name}
                      </Link>
                    )}
                    <p className="line-clamp-2 text-xs text-muted-foreground">{segment.summary[locale]}</p>
                    <p className="text-xs text-muted-foreground">
                      {pending ? t('list.saving') : t('list.rules', { count: segment.conditionCount })}
                    </p>
                  </td>
                  <td className="p-3">
                    <Badge tone={STATUS_TONE[segment.status]}>{t(`status.${segment.status}`)}</Badge>
                  </td>
                  <td className="p-3 text-end tabular-nums">
                    {segment.size === null ? (
                      <span className="text-muted-foreground">{t('list.sizeUnknown')}</span>
                    ) : (
                      countFormat.format(segment.size)
                    )}
                  </td>
                  <td className="p-3">{segment.owner}</td>
                  <td className="p-3 whitespace-nowrap">{dateFormat.format(new Date(segment.updatedAt))}</td>
                  {canWrite ? (
                    <td className="p-3">
                      <span className="flex justify-end gap-1">
                        <IconButton
                          size="sm"
                          disabled={pending}
                          label={t('list.duplicate', { name: segment.name })}
                          icon={<Copy />}
                          onClick={() => {
                            duplicate.mutate(segment);
                          }}
                        />
                        <IconButton
                          size="sm"
                          disabled={pending}
                          label={t('list.delete', { name: segment.name })}
                          icon={<Trash2 />}
                          onClick={() => {
                            setPendingDelete(segment);
                          }}
                        />
                      </span>
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <section aria-labelledby="page-title" className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 id="page-title" className="text-2xl font-semibold">
          {t('title')}
        </h1>
        {canWrite && wizardOn ? (
          <Button asChild className="ms-auto">
            <Link to="/segments/new">
              <Plus aria-hidden />
              {t('list.new')}
            </Link>
          </Button>
        ) : null}
      </div>
      <p className="text-sm text-muted-foreground">{t('mockNote')}</p>
      <div className="grid max-w-md gap-1.5">
        <Label htmlFor={searchId}>{t('list.search')}</Label>
        <Input
          id={searchId}
          type="search"
          placeholder={t('list.searchPlaceholder')}
          value={q}
          onChange={(event) => {
            const next = event.target.value;
            // replace: typing should not add one history entry per letter.
            setParams(next ? { q: next } : {}, { replace: true });
          }}
        />
      </div>
      {content}
      <DeleteDialog
        name={pendingDelete?.name ?? null}
        onCancel={() => {
          setPendingDelete(null);
        }}
        onConfirm={() => {
          if (pendingDelete) remove.mutate(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </section>
  );
}
