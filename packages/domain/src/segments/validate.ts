/**
 * WHAT   `validateSegment` (meaning checks on a typed tree) and `parseSegment` (unknown -> tree).
 * WHY    A tree can be well-typed and still wrong: an empty group, "between 500 and 100", an
 *        unknown city. The builder shows these next to the rule, the server refuses to save
 *        them, and the co-pilot must not hand the user a broken segment.
 * TOPIC  Two-layer validation: shape (zod) then meaning (domain rules); Result type.
 * HOW    `validateSegment` walks the tree and returns a list of issues. Each issue has a
 *        `code` (the UI translates it), the node's `path` and `id`, and an English message.
 *        `parseSegment` first checks the shape with zod, then runs `validateSegment`, and
 *        returns `Result<SegmentGroup, SegmentIssue[]>`, so the caller must handle both cases.
 * TRADE-OFF  Returning all issues (not just the first) costs a full walk, but the user sees
 *        every problem at once instead of fixing them one by one.
 * SAY IT "zod checks the shape, the domain checks the meaning, and both return data, not exceptions."
 * SEE    packages/domain/src/segments/schema.ts, packages/domain/src/segments/validate.test.ts
 */
import { err, ok, type Result } from '../core/result.ts';
import { findField, isOperatorFor, SEGMENT_FIELDS, type SegmentFieldDef } from './fields.ts';
import { SegmentGroupSchema } from './schema.ts';
import { countConditions, MAX_CONDITIONS, MAX_GROUP_DEPTH } from './tree.ts';
import type { NodeId, NodePath, SegmentCondition, SegmentGroup, SegmentNode } from './types.ts';

export const SEGMENT_ISSUE_CODES = [
  'invalidShape',
  'emptyGroup',
  'tooDeep',
  'tooManyConditions',
  'unknownField',
  'fieldTypeMismatch',
  'badOperator',
  'emptyValue',
  'badNumber',
  'badDate',
  'badRange',
  'unknownOption',
  'badWindow',
] as const;
export type SegmentIssueCode = (typeof SEGMENT_ISSUE_CODES)[number];

/** One problem in a rule tree. */
export interface SegmentIssue {
  readonly code: SegmentIssueCode;
  readonly path: NodePath;
  /** Id of the node with the problem ('' when the shape was too broken to know). */
  readonly nodeId: NodeId;
  /** English text for logs and the co-pilot; the UI translates `code` instead. */
  readonly message: string;
}

export interface ValidateOptions {
  /** Field catalog to check against; the built-in catalog by default. */
  readonly fields?: readonly SegmentFieldDef[];
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 3650;

function isDay(value: string): boolean {
  return DAY_PATTERN.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

function isDayCount(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= MAX_DAYS;
}

/**
 * Lists every problem in the tree. An empty list means the segment is valid.
 * @example
 * const issues = validateSegment(root);
 * if (issues.length === 0) save(root);
 */
export function validateSegment(root: SegmentNode, options: ValidateOptions = {}): SegmentIssue[] {
  const fields = options.fields ?? SEGMENT_FIELDS;
  const issues: SegmentIssue[] = [];
  const add = (code: SegmentIssueCode, node: SegmentNode, path: NodePath, message: string) => {
    issues.push({ code, path, nodeId: node.id, message });
  };

  if (countConditions(root) > MAX_CONDITIONS) {
    add('tooManyConditions', root, [], `A segment can have at most ${String(MAX_CONDITIONS)} conditions.`);
  }

  const walk = (node: SegmentNode, path: NodePath, depth: number) => {
    if (node.kind === 'group') {
      if (depth > MAX_GROUP_DEPTH) {
        add('tooDeep', node, path, `Groups can be nested at most ${String(MAX_GROUP_DEPTH)} levels deep.`);
      }
      if (node.children.length === 0) add('emptyGroup', node, path, 'This group has no rules.');
      node.children.forEach((child, i) => {
        walk(child, [...path, i], depth + 1);
      });
      return;
    }
    checkCondition(node, fields, (code, message) => {
      add(code, node, path, message);
    });
  };
  walk(root, [], 1);
  return issues;
}

function checkCondition(
  condition: SegmentCondition,
  fields: readonly SegmentFieldDef[],
  report: (code: SegmentIssueCode, message: string) => void,
): void {
  const field = findField(condition.field, fields);
  if (!field) {
    report('unknownField', `Unknown field "${condition.field}".`);
    return;
  }
  if (field.type !== condition.fieldType) {
    report('fieldTypeMismatch', `Field "${field.key}" is a ${field.type} field, not ${condition.fieldType}.`);
    return;
  }
  // Data from outside (JSON, the co-pilot) may carry an operator the type does not allow.
  if (!isOperatorFor(condition.fieldType, condition.operator)) {
    report('badOperator', `Operator "${condition.operator}" is not allowed for ${condition.fieldType} fields.`);
    return;
  }

  switch (condition.fieldType) {
    case 'string':
      if (condition.value !== null && condition.value.trim() === '') report('emptyValue', 'Enter a value.');
      return;
    case 'number':
      if (condition.operator === 'between') {
        const [min, max] = condition.value;
        if (!Number.isFinite(min) || !Number.isFinite(max)) report('badNumber', 'Enter two numbers.');
        else if (min > max) report('badRange', 'The first number must not be bigger than the second.');
      } else if (!Number.isFinite(condition.value)) {
        report('badNumber', 'Enter a number.');
      }
      return;
    case 'date':
      if (condition.operator === 'inLastDays' || condition.operator === 'notInLastDays') {
        if (!isDayCount(condition.value))
          report('badNumber', `Enter a whole number of days from 1 to ${String(MAX_DAYS)}.`);
      } else if (condition.operator === 'between') {
        const [from, to] = condition.value;
        if (!isDay(from) || !isDay(to)) report('badDate', 'Enter two dates.');
        else if (from > to) report('badRange', 'The start date must not be after the end date.');
      } else if (!isDay(condition.value)) {
        report('badDate', 'Enter a date.');
      }
      return;
    case 'enum': {
      if (condition.value.length === 0) {
        report('emptyValue', 'Choose at least one value.');
        return;
      }
      const options = field.options;
      if (options && options.length > 0) {
        const unknown = condition.value.filter((value) => !options.some((option) => option.value === value));
        if (unknown.length > 0) report('unknownOption', `Unknown value(s): ${unknown.join(', ')}.`);
      }
      return;
    }
    case 'boolean':
      return;
    case 'event':
      if (!Number.isInteger(condition.value) || condition.value < 0)
        report('badNumber', 'Enter a whole number of times.');
      if (!isDayCount(condition.withinDays)) {
        report('badWindow', `The time window must be 1 to ${String(MAX_DAYS)} days.`);
      }
      return;
  }
}

/** Turns a zod issue path like ['children', 1, 'children', 0, 'value'] into a node path [1, 0]. */
function nodePathFromZod(path: readonly PropertyKey[]): NodePath {
  const result: number[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const next = path[i + 1];
    if (path[i] === 'children' && typeof next === 'number') result.push(next);
  }
  return result;
}

/**
 * Parses unknown data (JSON, co-pilot output) into a valid segment root.
 * @example
 * const result = parseSegment(JSON.parse(text));
 * if (result.ok) builder.reset(result.value); else showIssues(result.error);
 */
export function parseSegment(input: unknown, options: ValidateOptions = {}): Result<SegmentGroup, SegmentIssue[]> {
  const parsed = SegmentGroupSchema.safeParse(input);
  if (!parsed.success) {
    return err(
      parsed.error.issues.map((issue) => ({
        code: 'invalidShape' as const,
        path: nodePathFromZod(issue.path),
        nodeId: '',
        message: `${issue.path.map(String).join('.') || '(root)'}: ${issue.message}`,
      })),
    );
  }
  const issues = validateSegment(parsed.data, options);
  return issues.length === 0 ? ok(parsed.data) : err(issues);
}
