/**
 * WHAT   Number, percent and time formatters for the dashboard, built on `Intl`.
 * WHY    Data is stored in UTC and as plain numbers. People read it in their own language and
 *        time zone, with the separators and digits their locale data says (plain "ar" uses
 *        Latin digits in current CLDR data; "ar-EG" would give "١٬٢٣٤").
 * TOPIC  Internationalisation with `Intl.NumberFormat` and `Intl.DateTimeFormat`; caching
 *        expensive objects.
 * HOW    `getFormatters(language)` builds the formatters once per language and caches them in
 *        a Map. Creating an `Intl` formatter is slow (it loads locale data); formatting with
 *        an existing one is fast, and we format hundreds of values per second.
 *        No time zone is passed, so `Intl` uses the user's zone; the input is UTC epoch ms.
 * TRADE-OFF  A module-level cache lives for the whole session. It holds at most one entry per
 *        language (two here), so that is fine.
 * SAY IT "Store UTC, format at the edge with Intl, and cache the formatter objects."
 * SEE    apps/portal/src/features/live-dashboard/components/KpiTiles.tsx, apps/portal/src/shared/lib/intl.ts,
 *        learn/design-system/rtl
 */
import { dateTimeFormat, numberFormat } from '@/shared/lib/intl.ts';

export interface Formatters {
  readonly integer: Intl.NumberFormat;
  readonly decimal: Intl.NumberFormat;
  readonly compact: Intl.NumberFormat;
  /** For values that are already percents (72.4 -> "72.4%"). */
  readonly percentValue: (value: number) => string;
  /** For fractions with a sign (0.12 -> "+12%"). */
  readonly signedPercent: Intl.NumberFormat;
  readonly currency: (value: number, currency: string) => string;
  readonly time: Intl.DateTimeFormat;
  readonly timeWithSeconds: Intl.DateTimeFormat;
  readonly dateTime: Intl.DateTimeFormat;
}

const cache = new Map<string, Formatters>();

/**
 * Formatters for a language, cached.
 * @example getFormatters('en').integer.format(1234); // "1,234"
 */
export function getFormatters(language: string): Formatters {
  const hit = cache.get(language);
  if (hit) return hit;
  const percent = numberFormat(language, { style: 'percent', maximumFractionDigits: 1 });
  const formatters: Formatters = {
    integer: numberFormat(language, { maximumFractionDigits: 0 }),
    decimal: numberFormat(language, { maximumFractionDigits: 1 }),
    compact: numberFormat(language, { notation: 'compact', maximumFractionDigits: 1 }),
    percentValue: (value) => percent.format(value / 100),
    signedPercent: numberFormat(language, {
      style: 'percent',
      maximumFractionDigits: 1,
      signDisplay: 'exceptZero',
    }),
    // The shared cache keeps one formatter per currency, so this stays cheap per call.
    currency: (value, currency) =>
      numberFormat(language, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value),
    time: dateTimeFormat(language, { hour: '2-digit', minute: '2-digit' }),
    timeWithSeconds: dateTimeFormat(language, { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    dateTime: dateTimeFormat(language, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
  };
  cache.set(language, formatters);
  return formatters;
}
