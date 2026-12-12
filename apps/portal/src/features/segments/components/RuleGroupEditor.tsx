/**
 * WHAT   `RuleGroupEditor`: one AND/OR group with its NOT switch, its children (rules and
 *        nested groups, rendered by calling itself), drop zones, and "add rule" / "add group".
 * WHY    The rule tree can be nested to any allowed depth. A recursive component mirrors the
 *        recursive data: a group renders groups.
 * TOPIC  Recursive components; Composite pattern in the UI; keys by id; nesting limit UX.
 * HOW    The component receives its group object and path key. For each child it renders
 *        either `RuleConditionRow` or itself, keyed by the child's id (NOT its index, which
 *        changes when rules move). Between children it shows a drop line while a drag targets
 *        that slot, and at the end a "drop here" zone that moves a rule INTO this group.
 *        "Add group" is disabled at the depth limit, with the reason shown next to it.
 * TRADE-OFF  Deep recursion renders deep DOM; the depth limit (4) keeps it readable and
 *        accessible. A flat list with indentation would virtualise better but hides nesting.
 * SAY IT "The component tree mirrors the data tree: a group component renders group components."
 * SEE    apps/portal/src/features/segments/components/RuleConditionRow.tsx, packages/domain/src/segments/tree.ts,
 *        learn/patterns/composite
 */
import { MAX_GROUP_DEPTH, canAddGroupAt, type SegmentFieldDef, type SegmentGroup } from '@atlas/domain/segments';
import { Badge, Button, IconButton, Label, Select, Switch, cn } from '@atlas/ui';
import { Copy, FolderPlus, Plus, Trash2 } from 'lucide-react';
import { Fragment, memo, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useAnnouncer } from '@/shared/a11y/useAnnouncer.ts';
import { useBuilderActions } from '../hooks/useBuilder.ts';
import { useFieldCatalog } from '../hooks/useFieldCatalog.ts';
import { focusLater, useIssueMap } from '../hooks/useIssues.ts';
import { fromPathKey, toPathKey, useDrag } from '../hooks/usePointerDrag.ts';
import { DragHandle } from './DragHandle.tsx';
import { RuleConditionRow } from './RuleConditionRow.tsx';

export interface RuleGroupEditorProps {
  readonly group: SegmentGroup;
  readonly pathKey: string;
  /** Parent group's key and this group's index in it ('' and 0 for the root). */
  readonly parentKey: string;
  readonly index: number;
  /** Id of the hidden "how to move" help text, shared by every handle. */
  readonly helpId: string;
}

/** The field a new rule starts with: City if the catalog has it, else the first field. */
function defaultField(fields: readonly SegmentFieldDef[]): SegmentFieldDef | undefined {
  return fields.find((f) => f.key === 'city') ?? fields[0];
}

function DropLine({ active }: { active: boolean }) {
  return active ? <li aria-hidden className="h-0.5 list-none rounded-full bg-primary" /> : null;
}

/**
 * A recursive group editor.
 * @example <RuleGroupEditor group={root} pathKey="" parentKey="" index={0} helpId={helpId} />
 */
export const RuleGroupEditor = memo(function RuleGroupEditor({
  group,
  pathKey,
  parentKey,
  index,
  helpId,
}: RuleGroupEditorProps) {
  const { t } = useTranslation('segments');
  const actions = useBuilderActions();
  const announce = useAnnouncer();
  const fields = useFieldCatalog();
  const issueMap = useIssueMap();
  const { drag } = useDrag();
  const notId = useId();
  const headingId = useId();
  const path = fromPathKey(pathKey);
  const isRoot = path.length === 0;
  const level = path.length + 1;
  const canNest = canAddGroupAt(path);
  const ownIssues = issueMap.get(group.id) ?? [];
  const target = drag?.target;
  const isTarget = (i: number) => target?.parentKey === pathKey && target.index === i;
  const name = t('builder.groupLabel', { level });

  const addRule = () => {
    const field = defaultField(fields);
    if (!field) return;
    const id = actions.addCondition(path, field);
    announce(t('builder.added'));
    // Put the keyboard user straight into the new rule's field picker.
    focusLater(`[data-field-picker="${id}"] button`);
  };

  return (
    <li
      data-drop-row={isRoot ? undefined : ''}
      data-parent-key={parentKey}
      data-index={index}
      className={cn('list-none', drag?.nodeId === group.id && 'opacity-50')}
    >
      <section
        aria-labelledby={headingId}
        className={cn(
          'grid gap-3 rounded-lg border p-3',
          isRoot ? 'bg-background' : 'border-dashed bg-muted/40',
          group.not && 'border-warning',
          ownIssues.length > 0 && 'border-danger/60',
        )}
      >
        <header className="flex flex-wrap items-center gap-2">
          {isRoot ? null : <DragHandle nodeId={group.id} pathKey={pathKey} name={name} helpId={helpId} />}
          <h3 id={headingId} className="sr-only">
            {name}
          </h3>
          {group.not ? <Badge tone="warning">{t('builder.notBadge')}</Badge> : null}
          <span className="text-sm font-medium">{t('builder.match')}</span>
          <div className="w-60">
            <Select<'and' | 'or'>
              aria-label={`${t('builder.match')} (${name})`}
              value={group.op}
              options={[
                { value: 'and', label: t('builder.matchAll') },
                { value: 'or', label: t('builder.matchAny') },
              ]}
              onValueChange={(op) => {
                actions.setGroupOp(path, op);
              }}
            />
          </div>
          <span className="flex items-center gap-2">
            <Switch
              id={notId}
              checked={group.not}
              onCheckedChange={() => {
                actions.toggleNot(path);
              }}
            />
            <Label htmlFor={notId} className="text-sm font-normal">
              {t('builder.not')}
            </Label>
          </span>
          {isRoot ? null : (
            <span className="ms-auto flex gap-1">
              <IconButton
                size="sm"
                label={`${t('builder.duplicateGroup')} (${name})`}
                icon={<Copy />}
                onClick={() => {
                  actions.duplicate(path);
                }}
              />
              <IconButton
                size="sm"
                label={`${t('builder.removeGroup')} (${name})`}
                icon={<Trash2 />}
                onClick={() => {
                  actions.remove(path);
                  announce(t('builder.removed'));
                  focusLater(`[data-add-rule="${parentKey}"]`);
                }}
              />
            </span>
          )}
        </header>

        {ownIssues.length > 0 ? (
          <p className="text-xs text-danger">{ownIssues.map((code) => t(`issues.${code}`)).join(' ')}</p>
        ) : null}

        <ol className="grid gap-2">
          {group.children.map((child, i) => {
            const childKey = toPathKey([...path, i]);
            return (
              <Fragment key={child.id}>
                <DropLine active={isTarget(i)} />
                {child.kind === 'group' ? (
                  <RuleGroupEditor group={child} pathKey={childKey} parentKey={pathKey} index={i} helpId={helpId} />
                ) : (
                  <RuleConditionRow
                    condition={child}
                    pathKey={childKey}
                    parentKey={pathKey}
                    index={i}
                    issueCodes={(issueMap.get(child.id) ?? []).join(',')}
                    helpId={helpId}
                  />
                )}
              </Fragment>
            );
          })}
          <DropLine active={isTarget(group.children.length)} />
        </ol>

        {drag && drag.nodeId !== group.id ? (
          <div
            data-drop-end=""
            data-parent-key={pathKey}
            data-index={group.children.length}
            className={cn(
              'rounded-md border border-dashed p-2 text-center text-xs text-muted-foreground',
              isTarget(group.children.length) && 'border-primary text-primary',
            )}
          >
            {t('builder.dropHere')}
          </div>
        ) : null}

        <footer className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" data-add-rule={pathKey} onClick={addRule}>
            <Plus aria-hidden />
            {t('builder.addRule')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={!canNest}
            aria-describedby={canNest ? undefined : `${headingId}-limit`}
            onClick={() => {
              const id = actions.addGroup(path, defaultField(fields));
              announce(t('builder.added'));
              focusLater(`[data-handle-id="${id}"]`);
            }}
          >
            <FolderPlus aria-hidden />
            {t('builder.addGroup')}
          </Button>
          {canNest ? null : (
            <span id={`${headingId}-limit`} className="text-xs text-muted-foreground">
              {t('builder.depthLimit', { max: MAX_GROUP_DEPTH })}
            </span>
          )}
        </footer>
      </section>
    </li>
  );
});
