/**
 * WHAT   Cached `Intl.NumberFormat` and `Intl.DateTimeFormat` objects, one per locale and options.
 * WHY    Creating an Intl formatter is slow (it loads locale data). Many components made a new
 *        one on every render; a pipeline node or a table row does that hundreds of times.
 * TOPIC  Memoisation outside React (a module-level cache); i18n with the Intl API.
 * HOW    The cache key is the locale plus the options as JSON. The first call builds the
 *        formatter; later calls with the same key return the same object.
 * TRADE-OFF  The cache never shrinks. That is fine: an app uses a handful of locale/option
 *        pairs. A cache keyed by user input would need a size limit (LRU).
 * SAY IT "Intl formatters are expensive to create and cheap to reuse, so cache them by locale and options."
 * SEE    apps/portal/src/features/customers/lib/format.ts, apps/portal/src/features/live-dashboard/lib/format.ts,
 *        learn/react-internals/memo-and-friends
 */

const numberCache = new Map<string, Intl.NumberFormat>();
const dateCache = new Map<string, Intl.DateTimeFormat>();

/**
 * A shared number formatter.
 * @example numberFormat('ar', { style: 'percent' }).format(0.25) // '٢٥٪'
 */
export function numberFormat(locale: string, options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = numberCache.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, options);
    numberCache.set(key, format);
  }
  return format;
}

/**
 * A shared date/time formatter.
 * @example dateTimeFormat('en', { dateStyle: 'medium' }).format(new Date())
 */
export function dateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let format = dateCache.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    dateCache.set(key, format);
  }
  return format;
}
