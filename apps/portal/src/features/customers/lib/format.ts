/**
 * WHAT   Number, money and date formatters for the Customers feature, cached per language.
 * WHY    Arabic users expect Arabic digits and their own date order; English users expect theirs.
 *        `Intl` does this correctly, but creating a formatter is slow, and a table with
 *        100 rows x 3 formatted cells would create 300 per render.
 * TOPIC  i18n with `Intl`; memoisation with a module-level cache.
 * HOW    `formatters(language)` builds the `Intl` objects once per language and returns the same
 *        object afterwards. Dates are stored in UTC and shown in the user's zone by `Intl`.
 * TRADE-OFF  A module-level cache lives for the whole session; with two languages it is tiny.
 * SAY IT "Create Intl formatters once per locale; never inside a cell renderer."
 *        The Intl objects themselves come from the shared cache in shared/lib/intl.ts.
 * SEE    apps/portal/src/features/customers/components/CustomerGrid.tsx, apps/portal/src/shared/lib/intl.ts
 */
import { dateTimeFormat, numberFormat } from '@/shared/lib/intl.ts';

export interface Formatters {
  number: (value: number) => string;
  money: (value: number) => string;
  date: (iso: string) => string;
  dateTime: (iso: string) => string;
}

const cache = new Map<string, Formatters>();

/**
 * Formatters for a language ('en' or 'ar').
 * @example formatters('ar').number(100000) // '١٠٠٬٠٠٠'
 */
export function formatters(language: string): Formatters {
  const cached = cache.get(language);
  if (cached) return cached;
  const number = numberFormat(language);
  const money = numberFormat(language, { style: 'currency', currency: 'AED', maximumFractionDigits: 0 });
  const date = dateTimeFormat(language, { dateStyle: 'medium' });
  const dateTime = dateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  const result: Formatters = {
    number: (value) => number.format(value),
    money: (value) => money.format(value),
    date: (iso) => date.format(new Date(iso)),
    dateTime: (iso) => dateTime.format(new Date(iso)),
  };
  cache.set(language, result);
  return result;
}
