/**
 * WHAT   The field-type registry: for each field type, its operators, icon and value editor.
 * WHY    The condition row must not grow a big `if (type === ...)` for every new type.
 *        Adding a field type means adding ONE entry here (open/closed principle).
 * TOPIC  Factory / registry pattern; mapped types that tie each entry to its own type.
 * HOW    `FIELD_TYPE_REGISTRY` is typed as `{ [T in FieldType]: FieldTypeConfig<T> }`, so the
 *        `number` entry's editor receives a `ConditionOf<'number'>` and must return one.
 *        TypeScript checks that every field type has an entry. `null` means "no value editor"
 *        (boolean rules are complete with just the operator).
 * TRADE-OFF  Picking the entry for a condition needs a `switch` (see ConditionValue.tsx),
 *        because TS cannot follow the link between `condition.fieldType` and the entry type
 *        through a dynamic index. The switch is small and type-safe; a cast would be shorter
 *        but would hide mistakes.
 * SAY IT "A typed registry maps each variant to its handler; new variants plug in without touching the row."
 * SEE    apps/portal/src/features/segments/components/value-editors.tsx,
 *        apps/portal/src/features/segments/components/RuleConditionRow.tsx, learn/patterns/factory-registry
 */
import {
  OPERATORS,
  type ConditionOf,
  type FieldType,
  type OperatorFor,
  type SegmentFieldDef,
} from '@atlas/domain/segments';
import { Calendar, CircleCheck, Hash, List, MousePointerClick, Type, type LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import {
  DateValueEditor,
  EnumValueEditor,
  EventValueEditor,
  NumberValueEditor,
  StringValueEditor,
} from './components/value-editors.tsx';

/** Props every value editor receives. `C` is the exact condition variant it edits. */
export interface ValueEditorProps<C> {
  readonly condition: C;
  readonly field: SegmentFieldDef | undefined;
  /** The field label in the current language, for accessible names. */
  readonly fieldLabel: string;
  readonly onChange: (next: C) => void;
  /** Called on blur: ends the "typing" undo step. */
  readonly onCommit: () => void;
  readonly invalid: boolean;
  readonly describedBy?: string | undefined;
}

export interface FieldTypeConfig<T extends FieldType> {
  readonly operators: readonly OperatorFor<T>[];
  readonly icon: LucideIcon;
  readonly ValueEditor: ComponentType<ValueEditorProps<ConditionOf<T>>> | null;
}

/**
 * One entry per field type.
 * @example FIELD_TYPE_REGISTRY.enum.operators // ['in', 'notIn']
 */
export const FIELD_TYPE_REGISTRY: { readonly [T in FieldType]: FieldTypeConfig<T> } = {
  string: { operators: OPERATORS.string, icon: Type, ValueEditor: StringValueEditor },
  number: { operators: OPERATORS.number, icon: Hash, ValueEditor: NumberValueEditor },
  date: { operators: OPERATORS.date, icon: Calendar, ValueEditor: DateValueEditor },
  enum: { operators: OPERATORS.enum, icon: List, ValueEditor: EnumValueEditor },
  boolean: { operators: OPERATORS.boolean, icon: CircleCheck, ValueEditor: null },
  event: { operators: OPERATORS.event, icon: MousePointerClick, ValueEditor: EventValueEditor },
};
