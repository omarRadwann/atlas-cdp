/**
 * WHAT   `TagsPanel`: shows a customer's tags and lets writers add or remove them.
 * WHY    Tags drive segments and campaigns. This panel saves PESSIMISTICALLY (waits for the
 *        server) so the reader can compare it with the optimistic consent switches.
 * TOPIC  Pessimistic mutation with pending UI; small inline form; immutable list helpers.
 * HOW    Add: the input is normalised with `normalizeTag`; the new full list is sent with PATCH.
 *        Remove: each tag has a small button with an accessible name ("Remove tag vip").
 *        While saving, controls are disabled and the list shows `aria-busy`.
 *        On success the hook writes the server's customer into the cache.
 * TRADE-OFF  The user waits ~300 ms per change. In return the tags on screen are always what the
 *        server stored; no rollback code is needed.
 * SAY IT "Pessimistic for data that drives other systems, optimistic for simple toggles."
 * SEE    apps/portal/src/features/customers/hooks/useTagMutations.ts, packages/domain/src/customers/tags.ts
 */
import { mergeTags, normalizeTag, removeTag } from '@atlas/domain/customers';
import { Badge, Button, Input } from '@atlas/ui';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHasPermission } from '@/app/store/hooks.ts';
import { useCustomer } from '../../hooks/useCustomer.ts';
import { useSaveTags } from '../../hooks/useTagMutations.ts';

/**
 * Tags for one customer, editable by writers.
 * @example <TagsPanel customerId="cus_000042" />
 */
export function TagsPanel({ customerId }: { customerId: string }) {
  const { t } = useTranslation('customers');
  const customer = useCustomer(customerId);
  const canWrite = useHasPermission('customers:write');
  const save = useSaveTags(customerId);
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState(false);

  const add = () => {
    const tag = normalizeTag(draft);
    if (!tag) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    save.mutate(mergeTags(customer.tags, [tag]), {
      onSuccess: () => {
        setDraft('');
      },
    });
  };

  return (
    <div className="grid gap-3">
      {customer.tags.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('tags.none')}</p>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-busy={save.isPending}>
          {customer.tags.map((tag) => (
            <li key={tag}>
              <Badge tone="primary" className="gap-1 pe-1">
                {tag}
                {canWrite ? (
                  <button
                    type="button"
                    className="rounded-full p-0.5 hover:bg-background/60 disabled:opacity-50"
                    aria-label={t('tags.remove', { tag })}
                    disabled={save.isPending}
                    onClick={() => {
                      save.mutate(removeTag(customer.tags, tag));
                    }}
                  >
                    <X className="size-3" aria-hidden />
                  </button>
                ) : null}
              </Badge>
            </li>
          ))}
        </ul>
      )}

      {canWrite ? (
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <Input
            aria-label={t('tags.newLabel')}
            placeholder={t('tags.newPlaceholder')}
            value={draft}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? 'tag-error' : undefined}
            disabled={save.isPending}
            onChange={(event) => {
              setDraft(event.target.value);
              setInvalid(false);
            }}
          />
          <Button type="submit" variant="outline" loading={save.isPending}>
            <Plus aria-hidden />
            {t('tags.add')}
          </Button>
        </form>
      ) : null}
      {invalid ? (
        <p id="tag-error" role="alert" className="text-xs text-danger">
          {t('tags.invalid')}
        </p>
      ) : null}
    </div>
  );
}
