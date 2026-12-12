/**
 * WHAT   `RuleConditionRow`: one rule: drag handle, field picker, operator select, value editor,
 *        duplicate and remove buttons, and its validation messages.
 * WHY    This is the leaf of the recursive editor. It is rendered many times, so it must be
 *        cheap to re-render and must skip rendering when its rule did not change.
 * TOPIC  `React.memo` + structural sharing; field-type registry; correlated unions.
 * HOW    The parent passes the condition OBJECT, a string path key and a string of issue codes.
 *        All are stable when nothing changed (structural sharing keeps the object identity),
 *        so `memo` skips the row. Typing in one rule re-renders that row only.
 *        `ConditionValue` picks the value editor from the registry with a `switch`, so each
 *        editor receives its exact condition type without a cast.
 * TRADE-OFF  Passing primitives and stable objects needs care at the call site; passing the
 *        array path would break `memo` because a new array is created on every render.
 * SAY IT "memo only helps when props keep their identity; structural sharing gives us that."
 * SEE    apps/portal/src/features/segments/field-registry.ts, apps/portal/src/features/segments/components/RuleGroupEditor.tsx,
 *        learn/react-internals/memo-and-friends
 */
import { findField, type SegmentCondition, type SegmentFieldDef } from '@atlas/domain/segments';
import { Combobox, IconButton, Select, cn } from '@atlas/ui';
import { Copy, Trash2 } from 'lucide-react';
import { memo, useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FIELD_TYPE_REGISTRY, type ValueEditorProps } from '../field-registry.ts';
import { useAnnouncer } from '@/shared/a11y/useAnnouncer.ts';
import { useBuilderActions } from '../hooks/useBuilder.ts';
import { useFieldCatalog, useLocale } from '../hooks/useFieldCatalog.ts';
import { focusLater } from '../hooks/useIssues.ts';
import { fromPathKey, useDrag } from '../hooks/usePointerDrag.ts';
import { DragHandle } from './DragHandle.tsx';

export interface RuleConditionRowProps {
  readonly condition: SegmentCondition;
  readonly pathKey: string;
  readonly parentKey: string;
  readonly index: number;
  /** Comma-separated issue codes for this rule ('' when valid). A string keeps memo working. */
  readonly issueCodes: string;
  readonly helpId: string;
}

type Shared = Omit<ValueEditorProps<never>, 'condition' | 'onChange'>;

/** Chooses the registry's value editor for the condition's type (type-safe, no casts). */
function ConditionValue({
  condition,
  shared,
  onChange,
}: {
  condition: SegmentCondition;
  shared: Shared;
  onChange: (next: SegmentCondition) => void;
}): ReactNode {
  switch (condition.fieldType) {
    case 'string': {
      const Editor = FIELD_TYPE_REGISTRY.string.ValueEditor;
      return Editor ? <Editor {...shared} condition={condition} onChange={onChange} /> : null;
    }
    case 'number': {
      const Editor = FIELD_TYPE_REGISTRY.number.ValueEditor;
      return Editor ? <Editor {...shared} condition={condition} onChange={onChange} /> : null;
    }
    case 'date': {
      const Editor = FIELD_TYPE_REGISTRY.date.ValueEditor;
      return Editor ? <Editor {...shared} condition={condition} onChange={onChange} /> : null;
    }
    case 'enum': {
      const Editor = FIELD_TYPE_REGISTRY.enum.ValueEditor;
      return Editor ? <Editor {...shared} condition={condition} onChange={onChange} /> : null;
    }
    case 'boolean': {
      const Editor = FIELD_TYPE_REGISTRY.boolean.ValueEditor;
      return Editor ? <Editor {...shared} condition={condition} onChange={onChange} /> : null;
    }
    case 'event': {
      const Editor = FIELD_TYPE_REGISTRY.event.ValueEditor;
      return Editor ? <Editor {...shared} condition={condition} onChange={onChange} /> : null;
    }
  }
}

/**
 * One editable rule.
 * @example <RuleConditionRow condition={c} pathKey="0" parentKey="" index={0} issueCodes="" helpId={id} />
 */
export const RuleConditionRow = memo(function RuleConditionRow({
  condition,
  pathKey,
  parentKey,
  index,
  issueCodes,
  helpId,
}: RuleConditionRowProps) {
  const { t } = useTranslation('segments');
  const locale = useLocale();
  const fields = useFieldCatalog();
  const actions = useBuilderActions();
  const announce = useAnnouncer();
  const { drag } = useDrag();
  const issueId = useId();
  const path = fromPathKey(pathKey);
  const field: SegmentFieldDef | undefined = findField(condition.field, fields);
  const fieldLabel = field ? field.label[locale] : condition.field;
  const name = `${String(index + 1)}: ${fieldLabel}`;
  const codes = issueCodes ? issueCodes.split(',') : [];
  const invalid = codes.length > 0;

  const fieldOptions = fields.map((f) => ({
    value: f.key,
    label: `${f.label[locale]} · ${t(`categories.${f.category}`)}`,
  }));
  const operatorOptions = FIELD_TYPE_REGISTRY[condition.fieldType].operators.map((op: string) => ({
    value: op,
    label: t(`operators.${condition.fieldType}.${op}`),
  }));

  return (
    <li
      data-drop-row=""
      data-parent-key={parentKey}
      data-index={index}
      className={cn('list-none', drag?.nodeId === condition.id && 'opacity-50')}
    >
      <div
        className={cn(
          'flex flex-wrap items-center gap-2 rounded-md border bg-surface p-2',
          invalid && 'border-danger/60',
        )}
      >
        <DragHandle nodeId={condition.id} pathKey={pathKey} name={name} helpId={helpId} />
        <div className="w-56" data-field-picker={condition.id}>
          <Combobox
            aria-label={t('builder.fieldFor', { n: index + 1 })}
            options={fieldOptions}
            value={condition.field}
            searchPlaceholder={t('builder.fieldSearch')}
            emptyText={t('builder.noFields')}
            onValueChange={(key) => {
              const next = findField(key, fields);
              if (next && next.key !== condition.field) actions.changeField(path, next);
            }}
          />
        </div>
        <div className="w-44">
          <Select<string>
            aria-label={t('builder.operator', { field: fieldLabel })}
            options={operatorOptions}
            value={condition.operator}
            onValueChange={(op) => {
              actions.changeOperator(path, op);
            }}
          />
        </div>
        <ConditionValue
          condition={condition}
          shared={{
            field,
            fieldLabel,
            invalid,
            describedBy: invalid ? issueId : undefined,
            onCommit: () => {
              actions.breakCoalescing();
            },
          }}
          onChange={(next) => {
            actions.updateCondition(path, next);
          }}
        />
        <span className="ms-auto flex gap-1">
          <IconButton
            size="sm"
            label={`${t('builder.duplicate')} ${name}`}
            icon={<Copy />}
            onClick={() => {
              actions.duplicate(path);
            }}
          />
          <IconButton
            size="sm"
            label={`${t('builder.remove')} ${name}`}
            icon={<Trash2 />}
            onClick={() => {
              actions.remove(path);
              announce(t('builder.removed'));
              // Focus the group's "Add rule" button, so keyboard users are not dropped to <body>.
              focusLater(`[data-add-rule="${parentKey}"]`);
            }}
          />
        </span>
      </div>
      {invalid ? (
        <p id={issueId} className="mt-1 ps-10 text-xs text-danger">
          {codes.map((code) => t(`issues.${code}`)).join(' ')}
        </p>
      ) : null}
    </li>
  );
});
