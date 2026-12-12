/**
 * WHAT   `MergeDialog`: asks "which profile is the same person?" and confirms the merge.
 * WHY    Merging changes who a customer is for every product that reads the profile. A
 *        destructive action needs a clear confirmation that says exactly what will happen,
 *        and that it can be undone.
 * TOPIC  Confirmation dialogs (Radix Dialog: focus trap, Escape, focus return); a generic
 *        Select with a typed value; derived state (the summary is computed, not stored).
 * HOW    The dialog is controlled by the page (`open`, `onOpenChange`). The user picks the
 *        other profile; the summary sentence updates; "Merge" calls `onConfirm(otherId)`.
 *        The chosen value resets each time the dialog opens (the dialog content mounts fresh).
 * TRADE-OFF  Picking from the people already on screen is simple but limited; a real tool
 *        would also search all customers.
 * SAY IT "Destructive actions get a dialog that names the exact effect and the way back."
 * SEE    apps/portal/src/features/identity-graph/hooks/useIdentityActions.ts
 */
import type { PersonNode } from '@atlas/domain/identity-graph';
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle, Label, Select } from '@atlas/ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

interface MergeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The person that stays. */
  person: PersonNode;
  /** Other people on screen that could be merged into `person`. */
  candidates: readonly PersonNode[];
  onConfirm: (mergeId: string) => void;
}

function MergeForm({
  person,
  candidates,
  onConfirm,
  onCancel,
}: Omit<MergeDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const { t } = useTranslation('identity-graph');
  const selectId = useId();
  const [mergeId, setMergeId] = useState<string | undefined>(candidates[0]?.id);
  const other = candidates.find((candidate) => candidate.id === mergeId);
  return (
    <>
      <DialogTitle>{t('merge.title', { name: person.name })}</DialogTitle>
      <DialogDescription>{t('merge.description')}</DialogDescription>
      <div className="grid gap-2">
        <Label htmlFor={selectId}>{t('merge.pick')}</Label>
        <Select<string>
          id={selectId}
          value={mergeId}
          onValueChange={setMergeId}
          options={candidates.map((candidate) => ({ value: candidate.id, label: candidate.name }))}
        />
      </div>
      {other ? (
        <p className="rounded-md bg-warning-soft p-3 text-sm text-warning" role="note">
          {t('merge.summary', { keep: person.name, merge: other.name })}
        </p>
      ) : null}
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        <Button
          variant="danger"
          disabled={!other}
          onClick={() => {
            if (other) onConfirm(other.id);
          }}
        >
          {t('merge.confirm')}
        </Button>
      </DialogFooter>
    </>
  );
}

/**
 * Confirmation dialog for merging two people.
 * @example <MergeDialog open={open} onOpenChange={setOpen} person={p} candidates={others} onConfirm={merge} />
 */
export function MergeDialog({ open, onOpenChange, ...rest }: MergeDialogProps) {
  const { t } = useTranslation('identity-graph');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('actions.close')}>
        {/* WHY a child component: its state resets every time the dialog opens. */}
        {open ? (
          <MergeForm
            {...rest}
            onCancel={() => {
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
