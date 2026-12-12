/**
 * WHAT   `foldSegment`: walks a segment tree bottom-up and combines results with a visitor.
 * WHY    Text, SQL and other outputs all need the same walk. Writing the recursion once means
 *        a new output is just a new visitor object (open/closed principle).
 * TOPIC  Visitor pattern (as a fold over a Composite tree); generics.
 * HOW    The visitor has one method per node kind. `foldSegment` calls `condition` for leaves,
 *        folds a group's children first, then calls `group` with the children's results.
 *        The result type `R` is generic: a string for text, `{ sql, params }` for SQL.
 * TRADE-OFF  A fold visits every node. The evaluator needs short-circuiting ("AND stops at the
 *        first false"), so it uses its own walk (see evaluate.ts).
 * SAY IT "The tree is the data, each visitor is one interpretation of it."
 * SEE    packages/domain/src/segments/text.ts, packages/domain/src/segments/query.ts,
 *        learn/patterns/visitor
 */
import type { NodePath, SegmentCondition, SegmentGroup, SegmentNode } from './types.ts';

/** One method per node kind; `R` is what each node turns into. */
export interface SegmentVisitor<R> {
  condition(condition: SegmentCondition, path: NodePath): R;
  group(group: SegmentGroup, children: readonly R[], path: NodePath): R;
}

/**
 * Folds the tree into one value of type R.
 * @example
 * const count = foldSegment(root, { condition: () => 1, group: (_g, kids) => kids.reduce((a, b) => a + b, 0) });
 */
export function foldSegment<R>(node: SegmentNode, visitor: SegmentVisitor<R>, path: NodePath = []): R {
  if (node.kind === 'condition') return visitor.condition(node, path);
  const children = node.children.map((child, i) => foldSegment(child, visitor, [...path, i]));
  return visitor.group(node, children, path);
}
