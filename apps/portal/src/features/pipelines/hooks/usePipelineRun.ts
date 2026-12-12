/**
 * WHAT   `usePipelineRun`: starts a run and feeds live run events from the WebSocket into the store.
 * WHY    A run takes seconds and reports progress per node. The canvas must light up nodes as the
 *        server reports them, and must recover if the connection drops in the middle.
 * TOPIC  Real-time: topic subscriptions, parsing `unknown` payloads with zod, resync from a
 *        snapshot; TanStack Query `fetchQuery` for one-off reads.
 * HOW    - Subscribe to `pipeline-run:<id>` while the editor is open (before any Run click, so
 *          no early event is missed).
 *        - Each payload is `unknown`; `RunEventSchema.safeParse` makes it a typed `RunEvent`,
 *          and the shared reducer updates `run` in the store.
 *        - After a reconnect or a sequence gap, the RealtimeClient asks for a snapshot. The mock
 *          has no snapshot for this topic, so on any snapshot we fetch `GET /run` instead.
 *        - `start()` saves first (the server runs the SAVED version), then POSTs /run.
 * TRADE-OFF  Run events are few (a handful per node), so we apply each one directly. A busy
 *        stream (hundreds per second) would need a batcher, as on the live dashboard.
 * SAY IT "Subscribe first, then start the job, and resync from the server's state after any gap."
 * SEE    packages/mock-server/src/pipelines/runner.ts, apps/portal/src/shared/realtime/hooks.ts
 */
import { pipelineRunTopic, RunEventSchema } from '@atlas/domain/pipelines';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { useRealtimeTopic } from '@/shared/realtime/hooks.ts';
import { useAppDispatch } from '@/app/store/hooks.ts';
import { addToast } from '@/app/store/notifications-slice.ts';
import { latestRunQuery, startPipelineRun } from '../api.ts';
import { useEditorStore, useEditorStoreApi } from '../store.ts';

export interface PipelineRun {
  start: () => Promise<void>;
  readonly starting: boolean;
}

/**
 * Live run state for the open pipeline.
 * @example
 * const { start, starting } = usePipelineRun(saveNow);
 */
export function usePipelineRun(saveNow: () => Promise<boolean>): PipelineRun {
  const store = useEditorStoreApi();
  const http = useHttpClient();
  const queryClient = useQueryClient();
  const dispatch = useAppDispatch();
  const { t } = useTranslation('pipelines');
  const pipelineId = useEditorStore((s) => s.pipelineId);

  const resync = useCallback(async () => {
    try {
      const latest = await queryClient.query({ ...latestRunQuery(http, pipelineId), staleTime: 0 });
      store.getState().actions.setRun(latest);
    } catch {
      // Not critical: the next live event will update the canvas anyway.
    }
  }, [http, pipelineId, queryClient, store]);

  // Show the last run when the editor opens (for example after a page reload during a run).
  useEffect(() => {
    void resync();
  }, [resync]);

  useRealtimeTopic(pipelineRunTopic(pipelineId), {
    onEvent: (event) => {
      const parsed = RunEventSchema.safeParse(event.payload);
      // PITFALL: never trust a socket payload's shape; a bad message is dropped, not rendered.
      if (parsed.success) store.getState().actions.applyRunEvent(parsed.data);
    },
    onSnapshot: () => void resync(),
  });

  const mutation = useMutation({ mutationFn: () => startPipelineRun(http, pipelineId) });
  const { mutateAsync, isPending } = mutation;

  const start = useCallback(async () => {
    const saved = await saveNow();
    if (!saved) {
      dispatch(addToast({ title: t('run.saveFirst'), tone: 'error' }));
      return;
    }
    try {
      await mutateAsync();
    } catch (error) {
      const apiError = toApiError(error);
      const description = apiError.kind === 'aborted' ? undefined : apiError.message;
      dispatch(addToast({ title: t('run.failedToStart'), tone: 'error', ...(description ? { description } : {}) }));
    }
  }, [dispatch, mutateAsync, saveNow, t]);

  return { start, starting: isPending };
}
