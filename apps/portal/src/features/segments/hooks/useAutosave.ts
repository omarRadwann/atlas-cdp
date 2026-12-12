/**
 * WHAT   `useAutosave`: saves the editor's changes a moment after the user stops editing, and
 *        handles the 409 "someone else saved first" conflict with "keep mine" / "take theirs".
 * WHY    Users forget to press Save. But two people (or two tabs) editing one segment must
 *        not silently overwrite each other.
 * TOPIC  Optimistic concurrency on the client; debounced side effects; TanStack mutations;
 *        a tiny state machine for save status.
 * HOW    - Status is one of: idle | saving | saved | error | conflict.
 *        - When the store is dirty and the rules are valid, a 1.5 s timer starts; any change
 *          restarts it (effect cleanup). Then we PUT the tree with the version it was based on.
 *        - Success: `markSaved(sentRoot, ...)` (not "the current root": the user may have typed
 *          during the request) and the detail cache is updated with the server's copy.
 *        - 409: status becomes `conflict`; autosave pauses until the user decides.
 *          Keep mine = fetch the latest version number, then PUT our tree on top of it.
 *          Take theirs = load the server copy into the store and clear the history.
 * TRADE-OFF  Saving the whole tree each time is simple and idempotent; sending patches would
 *        use less bandwidth but needs server-side merging.
 * SAY IT "Autosave is a debounced effect plus a version check; a 409 turns into a user decision, never a silent overwrite."
 * SEE    packages/mock-server/src/segments/store.ts, apps/portal/src/features/segments/components/dialogs.tsx
 */
import { validateSegment, type Segment } from '@atlas/domain/segments';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { segmentDetailQuery, segmentKeys, updateSegment } from '../api.ts';
import { selectIsDirty, type BuilderStore, type SegmentDetails } from '../store.ts';
import { useBuilder, useBuilderStore } from './useBuilder.ts';

export const AUTOSAVE_DELAY_MS = 1500;

export type SaveStatus =
  | { readonly kind: 'idle' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'saved' }
  | {
      readonly kind: 'error';
      readonly message: string;
      readonly failedRoot?: unknown;
      readonly failedDetails?: unknown;
    }
  | { readonly kind: 'conflict' };

/** The editable details of a saved segment. @example detailsOf(segment) */
export function detailsOf(segment: Segment): SegmentDetails {
  return {
    name: segment.name,
    description: segment.description,
    status: segment.status,
    schedule: segment.schedule,
  };
}

interface SaveInput {
  readonly store: BuilderStore;
  /** Use this version instead of the store's (for "keep mine"). */
  readonly version?: number;
}

/**
 * Autosave and manual save for one segment.
 * @example const { status, save, keepMine, takeTheirs } = useAutosave({ segmentId, enabled: autosaveOn });
 */
export function useAutosave({ segmentId, enabled }: { segmentId: string; enabled: boolean }) {
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const store = useBuilderStore();
  const [status, setStatus] = useState<SaveStatus>({ kind: 'idle' });
  const root = useBuilder((s) => s.root);
  const details = useBuilder((s) => s.details);
  const dirty = useBuilder(selectIsDirty);
  const valid = useMemo(() => validateSegment(root).length === 0, [root]) && details.name.trim().length >= 2;

  const mutation = useMutation({
    mutationFn: async ({ store: target, version }: SaveInput) => {
      const state = target.getState();
      const sentRoot = state.root;
      const sentDetails = state.details;
      const saved = await updateSegment(http, segmentId, {
        ...sentDetails,
        root: sentRoot,
        version: version ?? state.version,
      });
      return { saved, sentRoot, sentDetails };
    },
    onMutate: () => {
      setStatus({ kind: 'saving' });
    },
    onSuccess: ({ saved, sentRoot, sentDetails }, { store: target }) => {
      target.getState().actions.markSaved(sentRoot, sentDetails, saved.version);
      queryClient.setQueryData(segmentKeys.detail(segmentId), saved);
      void queryClient.invalidateQueries({ queryKey: segmentKeys.lists() });
      setStatus({ kind: 'saved' });
    },
    onError: (error, { store: target }) => {
      const apiError = toApiError(error);
      if (apiError.kind === 'http' && apiError.status === 409) {
        setStatus({ kind: 'conflict' });
        return;
      }
      const { root: failedRoot, details: failedDetails } = target.getState();
      setStatus({
        kind: 'error',
        message: apiError.kind === 'aborted' ? 'aborted' : apiError.message,
        failedRoot,
        failedDetails,
      });
    },
  });
  const { mutate, mutateAsync } = mutation;
  // True while the user's conflict choice is being carried out (keeps the dialog open and busy).
  const [resolving, setResolving] = useState(false);

  const save = useCallback(() => {
    mutate({ store });
  }, [mutate, store]);

  // The debounce: every change to the tree or details restarts the timer.
  // After a failure, wait for the next edit instead of retrying the same data in a loop.
  const failedSame = status.kind === 'error' && status.failedRoot === root && status.failedDetails === details;
  const paused = status.kind === 'saving' || status.kind === 'conflict' || failedSame;
  useEffect(() => {
    if (!enabled || !dirty || !valid || paused) return;
    const timer = setTimeout(save, AUTOSAVE_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [enabled, dirty, valid, paused, root, details, save]);

  /** Overwrite the server copy with ours, based on the latest version number. Resolves to true on success. */
  const keepMine = useCallback(async (): Promise<boolean> => {
    setResolving(true);
    try {
      const latest = await queryClient.query({ ...segmentDetailQuery(http, segmentId), staleTime: 0 });
      await mutateAsync({ store, version: latest.version });
      return true;
    } catch (error) {
      // A second 409 (someone saved AGAIN) is handled by onError: the dialog simply stays open.
      if (toApiError(error).kind !== 'http') setStatus({ kind: 'error', message: toApiError(error).kind });
      return false;
    } finally {
      setResolving(false);
    }
  }, [http, mutateAsync, queryClient, segmentId, store]);

  /** Drop our changes and load the server copy. Resolves to true on success. */
  const takeTheirs = useCallback(async (): Promise<boolean> => {
    setResolving(true);
    try {
      const latest = await queryClient.query({ ...segmentDetailQuery(http, segmentId), staleTime: 0 });
      store.getState().actions.reset(latest.root, detailsOf(latest), latest.version);
      setStatus({ kind: 'saved' });
      return true;
    } catch (error) {
      setStatus({ kind: 'error', message: toApiError(error).kind });
      return false;
    } finally {
      setResolving(false);
    }
  }, [http, queryClient, segmentId, store]);

  const conflictOpen = status.kind === 'conflict' || resolving;
  return { status, save, keepMine, takeTheirs, dirty, valid, conflictOpen, resolving };
}
