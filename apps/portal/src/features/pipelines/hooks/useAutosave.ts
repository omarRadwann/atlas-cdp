/**
 * WHAT   `useAutosave`: saves the draft 1.5 s after the last change, and handles conflicts.
 * WHY    Users forget to press Save. But saving on every drag frame would flood the server, and
 *        a blind save could overwrite a teammate's newer version.
 * TOPIC  Debounced autosave; optimistic concurrency (version + 409); TanStack Query mutations;
 *        reading fresh state in async code with `store.getState()`.
 * HOW    - The effect depends on `revision`. Every edit restarts a 1.5 s timer (debounce).
 *        - A save sends `baseVersion` = the version the draft started from, and remembers the
 *          revision it saved. If the user kept editing during the request, the draft is still
 *          "dirty" afterwards and the next timer saves again.
 *        - 409 Conflict: autosave stops and the store's `conflict` opens a dialog: load their
 *          version, or keep mine (take their version number, then save over it).
 *        - Only one save at a time; `saveNow()` is used by the Save button and before a run.
 * TRADE-OFF  Debounce means a crash in the last 1.5 s loses that work. Saving each change at
 *        once is safer but chatty. A real product might also keep a local draft in IndexedDB.
 * SAY IT "Autosave is a debounced effect on a revision counter, with a version check so it can never silently overwrite."
 * SEE    apps/portal/src/features/pipelines/api.ts, apps/portal/src/features/pipelines/components/ConflictDialog.tsx
 */
import { VERSION_CONFLICT_CODE, type Pipeline } from '@atlas/domain/pipelines';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { pipelineKeys, savePipeline } from '../api.ts';
import { toPipelineGraph } from '../model/flow-types.ts';
import { selectDirty, useEditorStore, useEditorStoreApi } from '../store.ts';

export const AUTOSAVE_DELAY_MS = 1500;

export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict' | 'read-only';

export interface Autosave {
  readonly status: SaveStatus;
  /** Saves now (if there is anything to save). Resolves false when the save failed. */
  saveNow: () => Promise<boolean>;
}

/**
 * Debounced, conflict-aware autosave for the open pipeline.
 * @example
 * const { status, saveNow } = useAutosave();
 */
export function useAutosave(): Autosave {
  const store = useEditorStoreApi();
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const pipelineId = useEditorStore((s) => s.pipelineId);
  const revision = useEditorStore((s) => s.revision);
  const dirty = useEditorStore(selectDirty);
  const conflict = useEditorStore((s) => s.conflict !== null);
  const readOnly = useEditorStore((s) => s.readOnly);

  const mutation = useMutation({
    mutationFn: (body: Parameters<typeof savePipeline>[2]) => savePipeline(http, pipelineId, body),
    onSuccess: (saved: Pipeline) => {
      // Keep the cache in step, so going back to the list and in again shows the saved copy.
      queryClient.setQueryData(pipelineKeys.detail(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: pipelineKeys.lists() });
    },
  });
  const { mutateAsync, isPending, isError } = mutation;

  const saveNow = useCallback(async (): Promise<boolean> => {
    // WHY getState(): this runs after awaits and timers; a value captured at render could be stale.
    const state = store.getState();
    if (state.readOnly || state.conflict) return false;
    if (state.revision === state.savedRevision) return true;
    const revisionAtSave = state.revision;
    try {
      const saved = await mutateAsync({ ...toPipelineGraph(state), baseVersion: state.version });
      store.getState().actions.markSaved(saved.version, revisionAtSave);
      return true;
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.kind === 'http' && apiError.status === 409 && apiError.code === VERSION_CONFLICT_CODE) {
        store.getState().actions.setConflict({ serverVersion: null });
      }
      return false;
    }
  }, [mutateAsync, store]);

  useEffect(() => {
    if (readOnly || !dirty || conflict || isPending) return;
    // Debounce: each new revision cancels the previous timer through the cleanup.
    const timer = setTimeout(() => void saveNow(), AUTOSAVE_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [revision, dirty, conflict, isPending, readOnly, saveNow]);

  const status: SaveStatus = readOnly
    ? 'read-only'
    : conflict
      ? 'conflict'
      : isPending
        ? 'saving'
        : isError && dirty
          ? 'error'
          : dirty
            ? 'dirty'
            : 'saved';
  return { status, saveNow };
}
