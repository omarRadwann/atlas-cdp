/**
 * WHAT   The segment rule tree (the "AST"): groups and typed conditions, as TypeScript types.
 * WHY    A segment is a tree like "(city is Dubai AND tier is gold) OR bought 3 times in 30 days".
 *        The builder edits it, the server evaluates it and the co-pilot will generate it. One
 *        precise type stops all three from creating a rule that makes no sense.
 * TOPIC  Advanced TypeScript: discriminated unions, mapped types, conditional types, indexed access.
 * HOW    - `OperatorValueMap` says, for every field type, which operators exist and what value
 *          each operator needs (e.g. number + 'between' needs a `[min, max]` tuple).
 *        - A mapped type turns that map into a union of `{ operator, value }` pairs, so the
 *          operator and the value are checked TOGETHER.
 *        - A second mapped type builds one condition variant per field type.
 *        - A group holds children that are conditions or groups (Composite pattern).
 * TRADE-OFF  These types are written by hand and the zod schema (schema.ts) is written again.
 *        We chose this so the types read clearly; `schema.ts` is annotated with these types,
 *        so the compiler fails if the two ever disagree.
 * SAY IT "The operator and value are one discriminated pair, so 'age between \"hello\"' does not compile."
 * SEE    packages/domain/src/segments/schema.ts, learn/typescript/mapped-types,
 *        learn/typescript/discriminated-unions, learn/patterns/composite
 */

/** A node id (unique inside one tree). Used for React keys, focus and drag and drop. */
export type NodeId = string;

/** A calendar day as text, `YYYY-MM-DD`. Days, not instants, are what people mean in rules. */
export type IsoDay = string;

/** Inclusive number range `[min, max]`. */
export type NumberRange = readonly [number, number];

/** Inclusive day range `[from, to]`. */
export type DayRange = readonly [IsoDay, IsoDay];

/**
 * For every field type: operator name -> the value that operator needs.
 * `null` means "this operator needs no value" (e.g. "is set").
 * PITFALL: add an operator here AND in `OPERATORS` below; a type test checks they match.
 */
export interface OperatorValueMap {
  string: {
    equals: string;
    notEquals: string;
    contains: string;
    startsWith: string;
    isSet: null;
    isNotSet: null;
  };
  number: {
    eq: number;
    neq: number;
    gt: number;
    gte: number;
    lt: number;
    lte: number;
    between: NumberRange;
  };
  date: {
    before: IsoDay;
    after: IsoDay;
    between: DayRange;
    inLastDays: number;
    notInLastDays: number;
  };
  enum: {
    in: readonly string[];
    notIn: readonly string[];
  };
  boolean: {
    isTrue: null;
    isFalse: null;
  };
  /** Event fields count events of one type inside a time window. The value is the count. */
  event: {
    atLeast: number;
    atMost: number;
    exactly: number;
  };
}

/** The six field types. Derived from the map, so the two can never drift apart. */
export type FieldType = keyof OperatorValueMap;

/**
 * The operators allowed for one field type.
 * @example type NumberOp = OperatorFor<'number'>; // 'eq' | 'neq' | ... | 'between'
 */
export type OperatorFor<T extends FieldType> = Extract<keyof OperatorValueMap[T], string>;

/** Every operator of every field type. */
export type AnyOperator = { [T in FieldType]: OperatorFor<T> }[FieldType];

/**
 * The value one operator of one field type needs (indexed access type).
 * @example type V = ValueFor<'number', 'between'>; // readonly [number, number]
 */
export type ValueFor<T extends FieldType, O extends OperatorFor<T>> = OperatorValueMap[T][O];

/**
 * A union of `{ operator, value }` pairs for one field type.
 * HOW: the mapped type makes an object `{ eq: {operator:'eq', value:number}, ... }`, then
 * `[OperatorFor<T>]` reads all its values at once, which gives the union.
 */
export type OperatorValue<T extends FieldType> = {
  [O in OperatorFor<T>]: { readonly operator: O; readonly value: ValueFor<T, O> };
}[OperatorFor<T>];

/** Fields every condition has. */
export interface ConditionBase<T extends FieldType> {
  readonly kind: 'condition';
  readonly id: NodeId;
  readonly fieldType: T;
  /** Field key from the catalog, e.g. 'city' or 'event.purchase'. */
  readonly field: string;
}

/**
 * Extra data only event conditions have (a conditional type).
 * WHY `unknown` and not `{}`: `X & unknown` is just `X`, and lint forbids the empty object type.
 */
export type ConditionExtras<T extends FieldType> = T extends 'event'
  ? { /** Count only events from the last N days. */ readonly withinDays: number }
  : unknown;

/**
 * A condition on one field type.
 * @example
 * const c: ConditionOf<'number'> = {
 *   kind: 'condition', id: 'n1', fieldType: 'number', field: 'lifetimeValue', operator: 'between', value: [100, 500],
 * };
 */
export type ConditionOf<T extends FieldType> = ConditionBase<T> & OperatorValue<T> & ConditionExtras<T>;

/** Any condition: one variant per field type (`fieldType` is the discriminant). */
export type SegmentCondition = { [T in FieldType]: ConditionOf<T> }[FieldType];

/** AND / OR. */
export type GroupOp = 'and' | 'or';

/**
 * A group of rules (Composite pattern): its children are conditions or other groups.
 * `not: true` negates the whole group ("NOT (a AND b)").
 */
export interface SegmentGroup {
  readonly kind: 'group';
  readonly id: NodeId;
  readonly op: GroupOp;
  readonly not: boolean;
  readonly children: readonly SegmentNode[];
}

/** One node of the tree. `kind` is the discriminant. */
export type SegmentNode = SegmentGroup | SegmentCondition;

/**
 * Where a node is: child indexes from the root. `[]` is the root, `[1, 0]` is the first child
 * of the root's second child.
 */
export type NodePath = readonly number[];

/** Text in both app languages. The domain stays free of i18n libraries. */
export interface Localized {
  readonly en: string;
  readonly ar: string;
}

/** The app's two languages. */
export type Locale = keyof Localized;
