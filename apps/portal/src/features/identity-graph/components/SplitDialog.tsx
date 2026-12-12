/**
 * WHAT   `SplitDialog`: "this profile is really two people" — choose the identifiers that
 *        belong to the other person, then confirm.
 * WHY    A wrong automatic match (for example a shared family tablet) must be fixable by a
 *        person. The dialog shows each identifier with its confidence, so weak links stand out.
 * TOPIC  Controlled checkboxes with a Set in state (immutable updates); confirmation dialog;
 *        disabling an action until the input is valid (derived, not stored).
 * HOW    `chosen` is a Set of identifier ids. Toggling makes a NEW Set (React compares by
 *        reference). "Split" is enabled only when at least one identifier is chosen.
 * TRADE-OFF  Checkboxes work for a handful of identifiers; a person with hundreds of cookies
 *        would need search and "select all weak links".
 * SAY IT "Keep a Set in state, but always replace it, never mutate it."
 * SEE    apps/portal/src/features/identity-graph/commands.ts
 */
import type { IdentityNodeType, PersonNode } from '@atlas/domain/identity-graph';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Label,
} from '@atlas/ui';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatConfidence } from '../model/node-style.ts';

export interface SplitCandidate {
  readonly id: string;
  readonly label: string;
  readonly type: IdentityNodeType;
  readonly confidence: number;
}

interface SplitDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  person: PersonNode;
  identifiers: readonly SplitCandidate[];
  onConfirm: (identifierIds: string[]) => void;
}

function SplitForm({
  person,
  identifiers,
  onConfirm,
  onCancel,
}: Omit<SplitDialogProps, 'open' | 'onOpenChange'> & { onCancel: () => void }) {
  const { t, i18n } = useTranslation('identity-graph');
  const baseId = useId();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string, on: boolean) => {
    setChosen((old) => {
      const next = new Set(old);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  return (
    <>
      <DialogTitle>{t('split.title', { name: person.name })}</DialogTitle>
      <DialogDescription>{t('split.description')}</DialogDescription>
      <fieldset className="grid max-h-72 gap-2 overflow-auto">
        <legend className="mb-1 text-sm font-medium">{t('split.pick')}</legend>
        {identifiers.map((identifier) => {
          const id = `${baseId}-${identifier.id}`;
          return (
            <div key={identifier.id} className="flex items-center gap-2">
              <Checkbox
                id={id}
                checked={chosen.has(identifier.id)}
                onCheckedChange={(state) => {
                  toggle(identifier.id, state === true);
                }}
              />
              <Label htmlFor={id} className="flex min-w-0 flex-1 items-center gap-2 font-normal">
                <span className="min-w-0 flex-1 truncate" dir="auto">
                  {identifier.label}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(`nodeType.${identifier.type}`)} · {formatConfidence(identifier.confidence, i18n.language)}
                </span>
              </Label>
            </div>
          );
        })}
      </fieldset>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t('split.summary', { count: chosen.size })}
      </p>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        <Button
          variant="danger"
          disabled={chosen.size === 0}
          onClick={() => {
            onConfirm([...chosen]);
          }}
        >
          {t('split.confirm')}
        </Button>
      </DialogFooter>
    </>
  );
}

/**
 * Confirmation dialog for splitting identifiers off a person.
 * @example <SplitDialog open={open} onOpenChange={setOpen} person={p} identifiers={ids} onConfirm={split} />
 */
export function SplitDialog({ open, onOpenChange, ...rest }: SplitDialogProps) {
  const { t } = useTranslation('identity-graph');
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent closeLabel={t('actions.close')}>
        {open ? (
          <SplitForm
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
