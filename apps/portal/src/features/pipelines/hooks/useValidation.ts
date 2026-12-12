/**
 * WHAT   `useValidationResult`: runs `validatePipeline` on the editor's structure and groups the
 *        issues by node; `ValidationContext` shares the result with the panel, toolbar and nodes.
 * WHY    "Is the pipeline valid?" is DERIVED state: it is computed from the graph, never stored.
 *        It is computed once per structural change and shared, not once per component.
 * TOPIC  Derived state; `useMemo`; context for read-mostly data; React Flow performance.
 * HOW    `createStructureSelector` gives a stable graph while only positions change, so
 *        `useMemo` re-validates only after a real edit (add, connect, settings).
 * TRADE-OFF  Every custom node reads this context, so all nodes re-render after a structural
 *        edit. That is a user action (rare), not a drag frame (60 per second), so it is fine.
 *        A per-node external store would avoid even that, at the cost of more code.
 * SAY IT "Never store what you can compute: validation is a memoised function of the graph's structure."
 * SEE    apps/portal/src/features/pipelines/model/structure.ts, packages/domain/src/pipelines/validate.ts
 */
import { isRunnable, validatePipeline, type ValidationIssue } from '@atlas/domain/pipelines';
import { createContext, use, useMemo, useState } from 'react';
import { createStructureSelector } from '../model/structure.ts';
import { useEditorStore } from '../store.ts';

export interface ValidationResult {
  readonly issues: readonly ValidationIssue[];
  readonly byNode: ReadonlyMap<string, readonly ValidationIssue[]>;
  readonly runnable: boolean;
}

const EMPTY: ValidationResult = { issues: [], byNode: new Map(), runnable: false };

/** Shares one validation result with every consumer. Provided by the editor. */
export const ValidationContext = createContext<ValidationResult>(EMPTY);

/**
 * Validates the open pipeline. Call it once (in the editor) and provide the result.
 * @example
 * const validation = useValidationResult();
 * <ValidationContext value={validation}>...</ValidationContext>
 */
export function useValidationResult(): ValidationResult {
  // WHY useState(factory): one memo cache per editor, created once, not on every render.
  const [selectStructure] = useState(createStructureSelector);
  const graph = useEditorStore(selectStructure);
  return useMemo(() => {
    const issues = validatePipeline(graph);
    const byNode = new Map<string, ValidationIssue[]>();
    for (const issue of issues) {
      if (!('nodeId' in issue)) continue;
      byNode.set(issue.nodeId, [...(byNode.get(issue.nodeId) ?? []), issue]);
    }
    return { issues, byNode, runnable: isRunnable(issues) };
  }, [graph]);
}

/**
 * Reads the shared validation result.
 * @example const { runnable } = useValidation();
 */
export function useValidation(): ValidationResult {
  return use(ValidationContext);
}
