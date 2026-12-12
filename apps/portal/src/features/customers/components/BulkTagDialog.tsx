/**
 * WHAT   `BulkTagDialog`: adds one or more tags to every selected customer in one request.
 * WHY    Marketers tag groups ("spring-sale") far more often than single people. Sending one
 *        request per row would be slow and could half-fail; one bulk request is all or nothing.
 * TOPIC  Controlled dialog (Radix via the design system); form submit with Enter; showing the
 *        normalised result before saving.
 * HOW    The user types "Spring Sale, vip". `parseTagInput` shows the clean tags as badges while
 *        typing, so there are no surprises. Submit calls `useBulkTag`; on success the dialog
 *        closes and the parent clears the selection.
 * TRADE-OFF  A plain text input with commas is less fancy than a token input, but it is fully
 *        keyboard accessible with no extra code.
 * SAY IT "Show the user the normalised value before you save it."
 * SEE    apps/portal/src/features/customers/hooks/useTagMutations.ts, packages/domain/src/customers/tags.ts
 */
import { parseTagInput } from '@atlas/domain/customers';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  FormField,
  Input,
} from '@atlas/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBulkTag } from '../hooks/useTagMutations.ts';
import { formatters } from '../lib/format.ts';

const MAX_TAGS = 5;

export interface BulkTagDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Customer ids to tag. */
  ids: readonly string[];
  onDone: () => void;
}

/**
 * Dialog to add tags to the selected customers.
 * @example <BulkTagDialog open={open} onOpenChange={setOpen} ids={selectedIds} onDone={clearSelection} />
 */
export function BulkTagDialog({ open, onOpenChange, ids, onDone }: BulkTagDialogProps) {
  const { t, i18n } = useTranslation('customers');
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);
  const bulk = useBulkTag();
  const tags = parseTagInput(text);
  const error =
    tags.length === 0
      ? t('bulk.errorEmpty')
      : tags.length > MAX_TAGS
        ? t('bulk.errorTooMany', { max: formatters(i18n.language).number(MAX_TAGS) })
        : undefined;

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      // Reset when closed, so the next open starts clean.
      setText('');
      setTouched(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent closeLabel={t('bulk.cancel')}>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setTouched(true);
            if (error) return;
            bulk.mutate(
              { ids: [...ids], tags },
              {
                onSuccess: () => {
                  onDone();
                  close(false);
                },
              },
            );
          }}
        >
          <DialogTitle>{t('bulk.title', { n: formatters(i18n.language).number(ids.length) })}</DialogTitle>
          <DialogDescription>{t('bulk.description')}</DialogDescription>
          <FormField label={t('bulk.label')} hint={t('bulk.hint')} error={touched ? error : undefined} required>
            {(control) => (
              <Input
                {...control}
                value={text}
                autoComplete="off"
                onChange={(event) => {
                  setText(event.target.value);
                }}
              />
            )}
          </FormField>
          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-1" aria-label={t('bulk.preview')} role="group">
              {tags.map((tag) => (
                <Badge key={tag} tone="primary">
                  {tag}
                </Badge>
              ))}
            </div>
          ) : null}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                close(false);
              }}
            >
              {t('bulk.cancel')}
            </Button>
            <Button type="submit" loading={bulk.isPending}>
              {t('bulk.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
