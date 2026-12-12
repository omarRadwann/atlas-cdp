/**
 * WHAT   The feature's three confirm dialogs: save conflict (409), unsaved changes on leave,
 *        and delete.
 * WHY    Each one is a decision the user must make on purpose; a dialog stops the flow and
 *        traps focus until the choice is made.
 * TOPIC  Radix Dialog (focus trap, Escape, title/description for screen readers); controlled
 *        dialogs driven by state machines elsewhere (the router blocker, the autosave hook).
 * HOW    All three are controlled (`open` + callbacks). The parent owns the state; these only
 *        render the choice. Buttons say exactly what will happen ("Take theirs", not "OK").
 * TRADE-OFF  `window.confirm` would be one line, but it cannot be styled, translated well,
 *        or tested with RTL, and it blocks the main thread.
 * SAY IT "Dialogs are controlled by the state that needs the decision, not by the button that opened them."
 * SEE    apps/portal/src/features/segments/hooks/useAutosave.ts, apps/portal/src/features/segments/routes/SegmentEditorRoute.tsx
 */
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@atlas/ui';
import { useTranslation } from 'react-i18next';

export interface ConflictDialogProps {
  readonly open: boolean;
  readonly busy: boolean;
  readonly onKeepMine: () => void;
  readonly onTakeTheirs: () => void;
}

/**
 * Asks how to resolve a 409 version conflict.
 * @example <ConflictDialog open={conflict} busy={saving} onKeepMine={keep} onTakeTheirs={take} />
 */
export function ConflictDialog({ open, busy, onKeepMine, onTakeTheirs }: ConflictDialogProps) {
  const { t } = useTranslation('segments');
  return (
    // Escape and outside clicks are blocked: closing without a choice would leave the conflict
    // unresolved. The corner close button is labelled "Take theirs" and does exactly that.
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onTakeTheirs();
      }}
    >
      <DialogContent
        closeLabel={t('editor.conflictClose')}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
        }}
        onInteractOutside={(event) => {
          event.preventDefault();
        }}
      >
        <DialogTitle>{t('editor.conflictTitle')}</DialogTitle>
        <DialogDescription>{t('editor.conflictDescription')}</DialogDescription>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onTakeTheirs}>
            {t('editor.takeTheirs')}
          </Button>
          <Button loading={busy} onClick={onKeepMine}>
            {t('editor.keepMine')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface UnsavedChangesDialogProps {
  readonly open: boolean;
  readonly onStay: () => void;
  readonly onLeave: () => void;
}

/**
 * Asks before leaving a page with unsaved changes.
 * @example <UnsavedChangesDialog open={blocker.state === 'blocked'} onStay={blocker.reset} onLeave={blocker.proceed} />
 */
export function UnsavedChangesDialog({ open, onStay, onLeave }: UnsavedChangesDialogProps) {
  const { t } = useTranslation('segments');
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onStay();
      }}
    >
      <DialogContent closeLabel={t('editor.stay')}>
        <DialogTitle>{t('editor.leaveTitle')}</DialogTitle>
        <DialogDescription>{t('editor.leaveDescription')}</DialogDescription>
        <DialogFooter>
          <Button variant="outline" onClick={onStay}>
            {t('editor.stay')}
          </Button>
          <Button variant="danger" onClick={onLeave}>
            {t('editor.leave')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export interface DeleteDialogProps {
  readonly name: string | null;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/**
 * Confirms deleting a segment. Open while `name` is not null.
 * @example <DeleteDialog name={pending?.name ?? null} onCancel={close} onConfirm={remove} />
 */
export function DeleteDialog({ name, onCancel, onConfirm }: DeleteDialogProps) {
  const { t } = useTranslation('segments');
  return (
    <Dialog
      open={name !== null}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent closeLabel={t('list.cancel')}>
        <DialogTitle>{t('list.deleteTitle')}</DialogTitle>
        <DialogDescription>{t('list.deleteDescription', { name: name ?? '' })}</DialogDescription>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            {t('list.cancel')}
          </Button>
          <Button variant="danger" onClick={onConfirm}>
            {t('list.deleteConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
