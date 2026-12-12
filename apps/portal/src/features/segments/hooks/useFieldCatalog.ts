/**
 * WHAT   `useFieldCatalog` (the fields a rule can use, from the API) and `useLocale` (en | ar).
 * WHY    Several components need the catalog and the current language; one hook each keeps
 *        the query options and the language rule in one place.
 * TOPIC  Custom hooks as the "container" layer; server state with an infinite stale time.
 * HOW    The catalog query never goes stale in a session. Until it loads, the built-in
 *        catalog from the domain is used, so the builder can render at once.
 * TRADE-OFF  Using the built-in list as a fallback hides a slow catalog request, but it means
 *        custom fields (if a real server had them) appear a moment later.
 * SAY IT "Custom hooks are the container layer: components ask for data, hooks know how."
 * SEE    apps/portal/src/features/segments/api.ts
 */
import { SEGMENT_FIELDS, type Locale, type SegmentFieldDef } from '@atlas/domain/segments';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useHttpClient } from '@/shared/api/clients-context.ts';
import { segmentFieldsQuery } from '../api.ts';

/**
 * The field catalog (API data, with the built-in catalog as a fallback while loading).
 * @example const fields = useFieldCatalog();
 */
export function useFieldCatalog(): readonly SegmentFieldDef[] {
  const http = useHttpClient();
  const query = useQuery(segmentFieldsQuery(http));
  return query.data?.fields ?? SEGMENT_FIELDS;
}

/**
 * The current UI language as a domain `Locale`.
 * @example const locale = useLocale(); segmentToText(root, locale)
 */
export function useLocale(): Locale {
  const { i18n } = useTranslation();
  return i18n.language === 'ar' ? 'ar' : 'en';
}
