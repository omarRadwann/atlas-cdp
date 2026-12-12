/**
 * WHAT   The dialog shown when a save is refused with 409 Conflict: load their version, or keep mine.
 * WHY    Two people (or two tabs) edited the same pipeline. Silently overwriting loses work;
 *        silently discarding loses work too. The user must choose.
 * TOPIC  Optimistic concurrency from the user's side; focus-trapped accessible dialogs (Radix).
 * HOW    The dialog is open while `conflict` is set in the store (autosave sets it).
 *        - "Load the newer version": fetch the server copy and replace the draft (history is cleared,
 *          because the old steps no longer match the graph).
 *        - "Keep my changes": fetch the server copy only to learn its version number, adopt it
 *          as our base (`rebase`), then save at once; this save overwrites theirs on purpose.
 * TRADE-OFF  No three-way merge: we offer "mine" or "theirs". Merging two graphs automatically
 *        is possible (by node id) but can produce a pipeline neither person designed.
 * SAY IT "On 409 we stop autosave and let the user choose mine or theirs; we never merge silently."
 * SEE    apps/portal/src/features/pipelines/hooks/useAutosave.ts, packages/mock-server/src/pipelines/store.ts
 */
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@atlas/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toApiError } from '@/shared/api/api-exception.ts';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { fetchPipeline } from '../api.ts';
import { useEditorStore, useEditorStoreApi } from '../store.ts';

/**
 * The conflict dialog. `saveNow` comes from `useAutosave`.
 * @example <ConflictDialog saveNow={saveNow} />
 */
export function ConflictDialog({ saveNow }: { saveNow: () => Promise<boolean> }) {
  const { t } = useTranslation('pipelines');
  const http = useHttpClient();
  const store = useEditorStoreApi();
  const open = useEditorStore((s) => s.conflict !== null);
  const pipelineId = useEditorStore((s) => s.pipelineId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolve = async (choice: 'mine' | 'theirs') => {
    setBusy(true);
    setError(null);
    try {
      const latest = await fetchPipeline(http, pipelineId);
      const { actions } = store.getState();
      if (choice === 'theirs') {
        actions.loadServerVersion(latest);
      } else {
        actions.rebase(latest.version);
        await saveNow();
      }
    } catch (caught) {
      const apiError = toApiError(caught);
      setError(apiError.kind === 'aborted' ? null : apiError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open}>
      <DialogContent
        closeLabel={t('conflict.close')}
        // The shared DialogContent always renders a close button; here a choice is required, so hide it.
        className="[&>button:last-child]:hidden"
        // The user must choose; Escape or a click outside must not hide the problem.
        onEscapeKeyDown={(event) => {
          event.preventDefault();
        }}
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogTitle>{t('conflict.title')}</DialogTitle>
        <DialogDescription>{t('conflict.description')}</DialogDescription>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <Button variant="outline" loading={busy} onClick={() => void resolve('theirs')}>
            {t('conflict.theirs')}
          </Button>
          <Button loading={busy} onClick={() => void resolve('mine')}>
            {t('conflict.mine')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
