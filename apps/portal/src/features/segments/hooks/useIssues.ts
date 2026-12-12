/**
 * WHAT   The validation issues of the current tree, by node id, shared through context; plus
 *        `focusLater`, which moves focus after React has rendered a change.
 * WHY    Validation runs once per tree change at the top; every group and row needs only its
 *        own issues. Keyboard moves and "add rule" must put focus somewhere sensible.
 * TOPIC  Derived state (computed, not stored); context for read-mostly data; focus management.
 * HOW    `useTreeIssues` derives issues with `useMemo` from the tree and the catalog.
 *        Groups read the map from `IssuesContext` and pass each row a primitive string of
 *        codes, so memoised rows re-render only when THEIR issues change.
 *        `focusLater` waits one task (`setTimeout 0`) so the moved or new element exists.
 * TRADE-OFF  Validating the whole tree on each change is O(n); n is at most 40 rules, so it
 *        is cheaper than tracking which part changed.
 * SAY IT "Never store what you can compute: issues are derived from the tree in render."
 * SEE    packages/domain/src/segments/validate.ts, apps/portal/src/features/segments/components/RuleGroupEditor.tsx
 */
import { validateSegment, type SegmentFieldDef, type SegmentGroup, type SegmentIssue } from '@atlas/domain/segments';
import { createContext, use, useMemo } from 'react';

/** Issue codes by node id. */
export type IssueMap = ReadonlyMap<string, readonly string[]>;

export const IssuesContext = createContext<IssueMap>(new Map());

/**
 * The issue map of the nearest builder.
 * @example const issues = useIssueMap().get(group.id) ?? [];
 */
export function useIssueMap(): IssueMap {
  return use(IssuesContext);
}

/**
 * Validates the tree (memoised) and groups the issues by node id.
 * @example const { issues, byId } = useTreeIssues(root, fields);
 */
export function useTreeIssues(root: SegmentGroup, fields: readonly SegmentFieldDef[]) {
  return useMemo(() => {
    const issues: SegmentIssue[] = validateSegment(root, { fields });
    const byId = new Map<string, string[]>();
    for (const issue of issues) byId.set(issue.nodeId, [...(byId.get(issue.nodeId) ?? []), issue.code]);
    return { issues, byId };
  }, [root, fields]);
}

/**
 * Focuses the first element matching `selector` after the current render.
 * WHY setTimeout: the element may be created or moved by the state change we just made.
 * @example focusLater(`[data-handle-id="${id}"]`)
 */
export function focusLater(selector: string): void {
  setTimeout(() => {
    document.querySelector<HTMLElement>(selector)?.focus();
  }, 0);
}
