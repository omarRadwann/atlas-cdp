/**
 * WHAT   `CustomerFilters`: the search box, city and tier filters, the view-mode toggle and a
 *        "clear filters" button. It reads and writes URL state only.
 * WHY    All list controls in one place, so both list modes share them and the URL is the single
 *        source of truth for "what am I looking at".
 * TOPIC  Debounced search; syncing a local input with URL state without an effect;
 *        accessible toggle buttons (`aria-pressed`).
 * HOW    - The input keeps a local `draft` so typing is instant. A debounced callback writes it
 *          to the URL after 300 ms (Enter writes at once).
 *        - If the URL changes from outside (back button, "clear filters"), the draft must follow.
 *          We compare with the URL value from the previous render and reset the draft DURING
 *          render; React re-renders at once, with no extra effect pass and no flicker.
 *        - Radix Select cannot use '' as a value, so "all" is a sentinel mapped to ''.
 * TRADE-OFF  Adjusting state during render is unusual-looking code; an effect would be more
 *        familiar but renders once with the wrong value and then again.
 * SAY IT "Local state for the keystrokes, URL state for the truth, and a debounce between them."
 * SEE    apps/portal/src/features/customers/hooks/useCustomerListState.ts, learn/react-internals/refs-and-effect-cleanup
 */
import { CUSTOMER_TIERS, type CustomerTier } from '@atlas/domain';
import { Button, Input, Label, Select, Spinner } from '@atlas/ui';
import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { customerFacetsQuery } from '../api.ts';
import type { CustomerListState, ListView, UpdateOptions } from '../hooks/useCustomerListState.ts';
import { useDebouncedCallback } from '@/shared/hooks/useDebouncedCallback.ts';

const SEARCH_DEBOUNCE_MS = 300;
const ALL = 'all';

export interface CustomerFiltersProps {
  state: CustomerListState;
  update: (patch: Partial<CustomerListState>, options?: UpdateOptions) => void;
  /** True while the list is fetching (shows a small spinner in the search box). */
  fetching: boolean;
}

/**
 * Filter bar for the customer list.
 * @example <CustomerFilters state={state} update={update} fetching={query.isFetching} />
 */
export function CustomerFilters({ state, update, fetching }: CustomerFiltersProps) {
  const { t } = useTranslation('customers');
  const http = useHttpClient();
  const facets = useQuery(customerFacetsQuery(http));

  const [draft, setDraft] = useState(state.search);
  const [urlSearch, setUrlSearch] = useState(state.search);
  // WHY set state during render: when the URL search changes from outside (back button), the
  // input must show it. React supports this pattern and re-renders before painting.
  if (urlSearch !== state.search) {
    setUrlSearch(state.search);
    setDraft(state.search);
  }

  const writeSearch = useDebouncedCallback((text: string) => {
    update({ search: text.trim() }, { replace: true });
  }, SEARCH_DEBOUNCE_MS);

  const typing = draft.trim() !== state.search;
  const hasFilters = state.search !== '' || state.city !== '' || state.tier !== '';

  const cityOptions = [
    { value: ALL, label: t('filters.allCities') },
    ...(facets.data?.cities ?? []).map((city) => ({ value: city, label: city })),
  ];
  const tierOptions: { value: CustomerTier | typeof ALL; label: string }[] = [
    { value: ALL, label: t('filters.allTiers') },
    ...CUSTOMER_TIERS.map((tier) => ({ value: tier, label: t(`tiers.${tier}`) })),
  ];

  const views: { value: ListView; label: string }[] = [
    { value: 'pages', label: t('view.pages') },
    { value: 'infinite', label: t('view.infinite') },
  ];

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="grid min-w-56 flex-1 gap-1.5">
        <Label htmlFor="customer-search">{t('filters.search')}</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            id="customer-search"
            type="search"
            className="ps-8 pe-8"
            placeholder={t('filters.searchPlaceholder')}
            value={draft}
            aria-describedby="customer-search-hint"
            onChange={(event) => {
              setDraft(event.target.value);
              writeSearch.run(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') writeSearch.flush();
            }}
          />
          {typing || fetching ? (
            <span className="absolute end-2.5 top-2.5" aria-hidden>
              <Spinner className="size-4" />
            </span>
          ) : null}
        </div>
        <p id="customer-search-hint" className="text-xs text-muted-foreground">
          {t('filters.searchHint')}
        </p>
      </div>

      <div className="grid w-44 gap-1.5">
        <span className="text-sm font-medium" aria-hidden>
          {t('filters.city')}
        </span>
        <Select
          aria-label={t('filters.city')}
          options={cityOptions}
          value={state.city || ALL}
          onValueChange={(value) => {
            update({ city: value === ALL ? '' : value });
          }}
        />
      </div>

      <div className="grid w-40 gap-1.5">
        <span className="text-sm font-medium" aria-hidden>
          {t('filters.tier')}
        </span>
        <Select
          aria-label={t('filters.tier')}
          options={tierOptions}
          value={state.tier || ALL}
          onValueChange={(value) => {
            update({ tier: value === ALL ? '' : value });
          }}
        />
      </div>

      {hasFilters ? (
        <Button
          variant="ghost"
          onClick={() => {
            writeSearch.cancel();
            update({ search: '', city: '', tier: '' });
          }}
        >
          <X aria-hidden />
          {t('filters.clear')}
        </Button>
      ) : null}

      <div role="group" aria-label={t('view.label')} className="ms-auto inline-flex rounded-md border p-0.5">
        {views.map((view) => (
          <Button
            key={view.value}
            size="sm"
            variant={state.view === view.value ? 'secondary' : 'ghost'}
            aria-pressed={state.view === view.value}
            onClick={() => {
              update({ view: view.value });
            }}
          >
            {view.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
