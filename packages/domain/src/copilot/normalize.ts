/**
 * WHAT   Text clean-up for the co-pilot parser: one spelling for each letter and digit.
 * WHY    People type "Abu Dhabi", "abu dhabi", "أبوظبي" or "ابوظبي", and Arabic digits like "٣".
 *        If the parser had to know every spelling, its patterns would explode. We clean the
 *        input AND the patterns with the same function, so they always meet.
 * TOPIC  Parsing: normalisation before matching; Unicode and Arabic text.
 * HOW    Lower case; remove Arabic short vowels and the stretching letter (tatweel); write all
 *        alef forms as one alef, final ya and ta marbuta in one form; Arabic-Indic digits ->
 *        ASCII digits; the Arabic comma -> ","; many spaces -> one space.
 * TRADE-OFF  Folding letters loses a little meaning (ة and ه become the same). A real search
 *        engine would use a proper Arabic analyser with stemming; for short commands this is enough.
 * SAY IT "Normalise the input and the patterns with the same function, so the matcher stays small."
 * SEE    packages/domain/src/copilot/lexicon.ts, learn/patterns/visitor
 */

const ARABIC_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;
const ARABIC_INDIC_ZERO = 0x0660;
const EASTERN_ARABIC_INDIC_ZERO = 0x06f0;

/**
 * Returns the cleaned form of a text, used for both the sentence and the patterns.
 * @example normalizeText('أبوظبي  ٣ مرات') // 'ابوظبي 3 مرات'
 */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - ARABIC_INDIC_ZERO))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - EASTERN_ARABIC_INDIC_ZERO))
    .replace(/،/g, ',')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** True when the text has Arabic letters. @example hasArabic('دبي') // true */
export function hasArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

/**
 * Turns a list of words or phrases into one regular expression source with word edges.
 * WHY a custom edge: `\b` only knows ASCII letters, so it fails around Arabic words. We use
 * "no letter or digit right before or after" instead, with the `u` flag.
 * Arabic words may also carry a one-letter prefix (و and, ب in, ل for, ف so), e.g. "ودبي".
 * @example new RegExp(alternatives(['dubai', 'دبي']), 'gu')
 */
export function alternatives(words: readonly string[]): string {
  const escaped = [...new Set(words.map(normalizeText))]
    // Longest first, so "abu dhabi" wins over "abu".
    .sort((a, b) => b.length - a.length)
    .map((word) => {
      const body = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
      return hasArabic(word) ? `(?:[وبلف])?${body}` : body;
    });
  return `(?<![\\p{L}\\p{N}])(?:${escaped.join('|')})(?![\\p{L}\\p{N}])`;
}
