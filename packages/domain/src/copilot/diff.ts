/**
 * WHAT   Turns a rule tree into readable lines and compares two trees line by line (a diff).
 * WHY    The co-pilot must never change a segment behind the user's back. It shows "what will
 *        change" (lines added and removed) and the user accepts or rejects it.
 * TOPIC  Algorithms: longest common subsequence (LCS) line diff; Visitor pattern (`foldSegment`).
 * HOW    `segmentToLines` walks the tree with `foldSegment` and returns one line per group header
 *        and per condition, with its depth for indentation. `diffLines` finds the longest list
 *        of lines both versions share (LCS, a table of size before x after), then walks the
 *        table to mark each line as same, added or removed.
 * TRADE-OFF  LCS costs O(n*m) time and memory. A segment has at most 40 rules, so that is tiny.
 *        Big text diffs use Myers' algorithm (as git does), which is faster on long, similar files.
 * SAY IT "Show a diff and let the user accept: generated output is a proposal, not a change."
 * SEE    packages/domain/src/segments/visitor.ts, apps/portal/src/features/copilot/components/DiffView.tsx
 */
import { conditionToText } from '../segments/text.ts';
import type { Locale, SegmentNode } from '../segments/types.ts';
import { foldSegment } from '../segments/visitor.ts';

/** One line of a rule tree, with its nesting depth (0 = root header). */
export interface SegmentLine {
  readonly text: string;
  readonly depth: number;
}

/** A line of a diff. `kind` is the discriminant. */
export interface DiffLine extends SegmentLine {
  readonly kind: 'same' | 'added' | 'removed';
}

const GROUP_WORDS = {
  en: { and: 'All of these (AND)', or: 'Any of these (OR)', not: 'NOT' },
  ar: { and: 'كل ما يلي (و)', or: 'أي مما يلي (أو)', not: 'ليس' },
} as const;

/**
 * Lists a rule tree as lines: group headers and conditions, in order.
 * @example
 * segmentToLines(root, 'en');
 * // [{ text: 'All of these (AND)', depth: 0 }, { text: 'City is any of Dubai', depth: 1 }]
 */
export function segmentToLines(root: SegmentNode, locale: Locale): SegmentLine[] {
  const words = GROUP_WORDS[locale];
  return foldSegment<SegmentLine[]>(root, {
    condition: (condition, path) => [{ text: conditionToText(condition, locale), depth: path.length }],
    group: (group, children, path) => {
      const header = group.not ? `${words.not} ${words[group.op]}` : words[group.op];
      return [{ text: header, depth: path.length }, ...children.flat()];
    },
  });
}

const sameLine = (a: SegmentLine, b: SegmentLine) => a.text === b.text && a.depth === b.depth;

/**
 * Compares two lists of lines. Unchanged lines are 'same'; the rest are 'removed' or 'added'.
 * @example
 * diffLines([{ text: 'A', depth: 0 }], [{ text: 'A', depth: 0 }, { text: 'B', depth: 1 }]);
 * // [{ kind: 'same', text: 'A', depth: 0 }, { kind: 'added', text: 'B', depth: 1 }]
 */
export function diffLines(before: readonly SegmentLine[], after: readonly SegmentLine[]): DiffLine[] {
  const n = before.length;
  const m = after.length;
  // lcs[i][j] = length of the longest common subsequence of before[i..] and after[j..].
  const lcs: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const a = before[i];
      const b = after[j];
      const row = lcs[i];
      if (!a || !b || !row) continue;
      row[j] = sameLine(a, b) ? (lcs[i + 1]?.[j + 1] ?? 0) + 1 : Math.max(lcs[i + 1]?.[j] ?? 0, row[j + 1] ?? 0);
    }
  }
  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    const a = before[i];
    const b = after[j];
    if (a && b && sameLine(a, b)) {
      result.push({ kind: 'same', ...a });
      i++;
      j++;
    } else if (a && (!b || (lcs[i + 1]?.[j] ?? 0) >= (lcs[i]?.[j + 1] ?? 0))) {
      // On a tie, removals come first, as in `git diff`.
      result.push({ kind: 'removed', ...a });
      i++;
    } else if (b) {
      result.push({ kind: 'added', ...b });
      j++;
    }
  }
  return result;
}
