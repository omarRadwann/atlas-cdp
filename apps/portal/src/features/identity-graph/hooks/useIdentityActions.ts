/**
 * WHAT   `useIdentityActions`: expand, merge, split, undo and redo for the explorer, with
 *        loading flags and toasts.
 * WHY    These actions mix three worlds: the server (HTTP), the server-state cache (TanStack
 *        Query) and the local working copy (Zustand + history). One hook keeps that
 *        orchestration out of the components.
 * TOPIC  TanStack Query mutations; optimistic updates with rollback (undo/redo); cache
 *        invalidation without refetch; container/hook vs view split.
 * HOW    - merge/split are PESSIMISTIC: the server decides what moves, so we wait for its
 *          patch, then `commit` a command built from it.
 *        - undo/redo are OPTIMISTIC: the store changes the graph at once and returns the
 *          server call; if that call fails, `rollback` puts the graph back and a toast explains.
 *        - After any change, identity queries are marked stale with `refetchType: 'none'`:
 *          the NEXT visit refetches, but the open working copy is not replaced.
 *        - expand reads through the query cache (`fetchQuery`), so a second expand of the
 *          same node within a minute costs no request.
 * TRADE-OFF  Mixing optimistic and pessimistic flows is more code than one style, but each
 *        fits its case: the server must plan a merge, while an undo already knows its result.
 * SAY IT "Merge waits for the server's plan; undo is optimistic and rolls back on failure."
 * SEE    apps/portal/src/features/identity-graph/store.ts, apps/portal/src/features/identity-graph/commands.ts
 */
import type { MergeRequest, SplitRequest } from '@atlas/domain/identity-graph';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppDispatch } from '@/app/store/hooks.ts';
import { addToast } from '@/app/store/notifications-slice.ts';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import {
  identityKeys,
  mergeIdentities,
  neighborsQuery,
  runEffect,
  splitIdentity,
  type IdentityEffect,
} from '../api.ts';
import { mergeCommand, splitCommand } from '../commands.ts';
import { useExplorerStore } from '../store.ts';

/** Most nodes the explorer keeps after an expand (the DOM renderer is built for hundreds). */
export const MAX_EXPLORER_NODES = 400;

function errorText(error: unknown): string {
  const apiError = toApiError(error);
  return apiError.kind === 'aborted' ? '' : apiError.message;
}

/**
 * Actions for the neighbourhood explorer.
 * @example const { expand, merge, undo, busy } = useIdentityActions();
 */
export function useIdentityActions() {
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  const { t } = useTranslation('identity-graph');
  const [expandingId, setExpandingId] = useState<string | null>(null);

  const markStale = () => queryClient.invalidateQueries({ queryKey: identityKeys.all, refetchType: 'none' });
  const fail = (title: string, error: unknown) => {
    dispatch(addToast({ title, description: errorText(error), tone: 'error' }));
  };

  const mergeMutation = useMutation({
    mutationFn: (variables: { body: MergeRequest; label: string }) => mergeIdentities(http, variables.body),
    onSuccess: (response, { body, label }) => {
      useExplorerStore.getState().commit(mergeCommand(label, body, response));
      dispatch(addToast({ title: t('toast.merged'), description: label, tone: 'success' }));
      return markStale();
    },
    onError: (error) => {
      fail(t('toast.mergeFailed'), error);
    },
  });

  const splitMutation = useMutation({
    mutationFn: (variables: { body: SplitRequest; label: string }) => splitIdentity(http, variables.body),
    onSuccess: (response, { body, label }) => {
      useExplorerStore.getState().commit(splitCommand(label, body, response));
      dispatch(addToast({ title: t('toast.split'), description: label, tone: 'success' }));
      return markStale();
    },
    onError: (error) => {
      fail(t('toast.splitFailed'), error);
    },
  });

  const historyMutation = useMutation({
    mutationFn: (variables: { effect: IdentityEffect; kind: 'undo' | 'redo' }) => runEffect(http, variables.effect),
    onSuccess: () => markStale(),
    onError: (error, { kind }) => {
      // Rollback: the screen already changed; put it back the way the server still has it.
      useExplorerStore.getState().rollback(kind);
      fail(kind === 'undo' ? t('toast.undoFailed') : t('toast.redoFailed'), error);
    },
  });

  const busy = mergeMutation.isPending || splitMutation.isPending || historyMutation.isPending;

  const { mutate: mutateMerge } = mergeMutation;
  const { mutate: mutateSplit } = splitMutation;
  const { mutate: mutateHistory } = historyMutation;

  // WHY useCallback: these functions reach the renderer (through context). New functions on
  // every render would re-render every memoized node.
  const expand = useCallback(
    async (nodeId: string) => {
      setExpandingId(nodeId);
      try {
        const response = await queryClient.query(neighborsQuery(http, nodeId));
        const current = useExplorerStore.getState().doc.graph;
        const known = new Set(current.nodes.map((node) => node.id));
        const added = response.graph.nodes.filter((node) => !known.has(node.id)).length;
        if (current.nodes.length + added > MAX_EXPLORER_NODES) {
          dispatch(addToast({ title: t('toast.tooMany', { max: MAX_EXPLORER_NODES }), tone: 'info' }));
          return;
        }
        useExplorerStore.getState().addGraph(response.graph);
        dispatch(addToast({ title: t('toast.expanded', { count: added }), tone: 'info' }));
      } catch (error) {
        dispatch(addToast({ title: t('toast.expandFailed'), description: errorText(error), tone: 'error' }));
      } finally {
        setExpandingId(null);
      }
    },
    [queryClient, http, dispatch, t],
  );

  const merge = useCallback((body: MergeRequest, label: string) => mutateMerge({ body, label }), [mutateMerge]);
  const split = useCallback((body: SplitRequest, label: string) => mutateSplit({ body, label }), [mutateSplit]);

  const undo = useCallback(() => {
    // PITFALL: two quick clicks would send two calls out of order; wait for the first.
    if (busy) return;
    const effect = useExplorerStore.getState().undo();
    if (effect) mutateHistory({ effect, kind: 'undo' });
  }, [busy, mutateHistory]);

  const redo = useCallback(() => {
    if (busy) return;
    const effect = useExplorerStore.getState().redo();
    if (effect) mutateHistory({ effect, kind: 'redo' });
  }, [busy, mutateHistory]);

  return useMemo(
    () => ({ busy, expandingId, expand, merge, split, undo, redo }),
    [busy, expandingId, expand, merge, split, undo, redo],
  );
}
