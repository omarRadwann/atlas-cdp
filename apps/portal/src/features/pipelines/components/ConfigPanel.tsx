/**
 * WHAT   The side panel for the selection: one node -> its name, settings (generated form),
 *        connections and a keyboard "connect" form; several nodes -> align and delete; none -> help.
 * WHY    Editing inside tiny canvas nodes is awkward and hard to make accessible. A side panel has
 *        room for real form controls, labels and error messages.
 * TOPIC  React Flow performance: subscribe to the selected node's DATA, not to the node, so a
 *        drag (which changes `position` only) does not re-render the panel. Remounting a form with `key`.
 * HOW    `selectSelectedIds` returns a string ("n1,n2"), a primitive, so selection changes are
 *        cheap to compare. The single-node view reads `node.data` (same object reference
 *        during a drag) and edges touching that node (joined into a string key).
 *        The form is keyed by `nodeId + formKey`: a new node, or an undo, gives a fresh form.
 * TRADE-OFF  The panel shows one node at a time. Bulk-editing settings of several nodes of the
 *        same kind would be powerful but complex.
 * SAY IT "Panels subscribe to the smallest slice they render, so the canvas can update 60 times a second without them."
 * SEE    apps/portal/src/features/pipelines/components/SchemaForm.tsx, apps/portal/src/features/pipelines/store.ts
 */
import { getNodeKindSpec } from '@atlas/domain/pipelines';
import { Button, FormField, IconButton, Input, Kbd } from '@atlas/ui';
import { AlignHorizontalDistributeCenter, AlignStartHorizontal, AlignStartVertical, Trash, X } from 'lucide-react';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { useNodeLabels } from '../hooks/useNodeLabels.ts';
import { KIND_ICONS } from '../registry/presentation.ts';
import { selectSelectedIds, useEditorActions, useEditorStore } from '../store.ts';
import { KeyboardConnect } from './KeyboardConnect.tsx';
import { SchemaForm } from './SchemaForm.tsx';

function Shortcuts() {
  const { t } = useTranslation('pipelines');
  const rows: [string, string][] = [
    ['Tab', t('help.tab')],
    ['Enter', t('help.enter')],
    ['← ↑ → ↓', t('help.arrows')],
    ['Delete', t('help.delete')],
    ['Ctrl + Z / Ctrl + Y', t('help.undoRedo')],
    ['Ctrl + C / Ctrl + V', t('help.copyPaste')],
    ['Ctrl + A', t('help.selectAll')],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-xs">
      {rows.map(([keys, text]) => (
        <div key={keys} className="contents">
          <dt>
            <Kbd dir="ltr">{keys}</Kbd>
          </dt>
          <dd className="text-muted-foreground">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

function SingleNode({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation('pipelines');
  const actions = useEditorActions();
  const data = useEditorStore((s) => s.nodes.find((n) => n.id === nodeId)?.data);
  const readOnly = useEditorStore((s) => s.readOnly);
  const formKey = useEditorStore((s) => s.formKey);
  const labels = useNodeLabels();
  // Edges touching this node, as "id|source|target" strings: stable while only positions change.
  const links = useEditorStore(
    useShallow((s) =>
      s.edges.filter((e) => e.source === nodeId || e.target === nodeId).map((e) => `${e.id}|${e.source}|${e.target}`),
    ),
  );
  const onCommit = useCallback(
    (config: Record<string, unknown>) => {
      actions.updateNodeData(nodeId, { config });
    },
    [actions, nodeId],
  );

  if (!data) return null;
  const spec = getNodeKindSpec(data.kind);
  const Icon = KIND_ICONS[data.kind];

  return (
    <div className="grid gap-4">
      <header className="flex items-start gap-2">
        <Icon className="mt-1 size-5 text-muted-foreground" aria-hidden />
        <div>
          <h2 className="font-semibold">{t(`kinds.${data.kind}.name`)}</h2>
          <p className="text-xs text-muted-foreground">{t(`kinds.${data.kind}.description`)}</p>
        </div>
      </header>

      <FormField label={t('config.label')}>
        {(control) => (
          <Input
            {...control}
            // Keyed by node AND formKey: another node, or an undo of a rename, shows the right name.
            key={`label-${nodeId}-${String(formKey)}`}
            defaultValue={data.label}
            maxLength={60}
            disabled={readOnly}
            onChange={(event) => {
              const label = event.target.value.trim();
              if (label) actions.updateNodeData(nodeId, { label });
            }}
          />
        )}
      </FormField>

      <section aria-labelledby="config-settings" className="grid gap-2">
        <h3 id="config-settings" className="text-sm font-semibold">
          {t('config.settings')}
        </h3>
        <SchemaForm
          key={`${nodeId}-${String(formKey)}`}
          schema={spec.configSchema}
          value={data.config}
          onCommit={onCommit}
          disabled={readOnly}
        />
      </section>

      <section aria-labelledby="config-links" className="grid gap-2">
        <h3 id="config-links" className="text-sm font-semibold">
          {t('config.connections')}
        </h3>
        {links.length === 0 ? <p className="text-xs text-muted-foreground">{t('config.noConnections')}</p> : null}
        <ul className="grid gap-1">
          {links.map((entry) => {
            const [edgeId = '', source = '', target = ''] = entry.split('|');
            const text =
              source === nodeId
                ? t('config.to', { node: labels[target] ?? target })
                : t('config.from', { node: labels[source] ?? source });
            return (
              <li key={edgeId} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-sm">
                <span className="truncate">{text}</span>
                {readOnly ? null : (
                  <IconButton
                    size="sm"
                    label={t('config.removeConnection', { text })}
                    icon={<X />}
                    onClick={() => {
                      actions.removeEdges([edgeId]);
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {readOnly ? null : <KeyboardConnect key={nodeId} nodeId={nodeId} />}

      {readOnly ? null : (
        <Button
          variant="outline"
          className="text-danger"
          onClick={() => {
            actions.deleteNodes([nodeId]);
          }}
        >
          <Trash aria-hidden />
          {t('config.deleteNode')}
        </Button>
      )}
    </div>
  );
}

/**
 * The selection panel.
 * @example <ConfigPanel />
 */
export function ConfigPanel() {
  const { t } = useTranslation('pipelines');
  const selected = useEditorStore(selectSelectedIds);
  const readOnly = useEditorStore((s) => s.readOnly);
  const actions = useEditorActions();
  const ids = selected === '' ? [] : selected.split(',');
  const [first] = ids;

  if (ids.length === 1 && first) return <SingleNode nodeId={first} />;

  if (ids.length > 1) {
    return (
      <div className="grid gap-3">
        <h2 className="font-semibold">{t('config.manySelected', { count: ids.length })}</h2>
        {readOnly ? null : (
          <>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('toolbar.align')}>
              <Button size="sm" variant="outline" onClick={() => actions.alignSelection('left')}>
                <AlignStartVertical aria-hidden />
                {t('toolbar.alignLeft')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => actions.alignSelection('top')}>
                <AlignStartHorizontal aria-hidden />
                {t('toolbar.alignTop')}
              </Button>
              <Button size="sm" variant="outline" onClick={() => actions.alignSelection('distribute')}>
                <AlignHorizontalDistributeCenter aria-hidden />
                {t('toolbar.distribute')}
              </Button>
            </div>
            <Button variant="outline" className="text-danger" onClick={actions.deleteSelection}>
              <Trash aria-hidden />
              {t('config.deleteSelected')}
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      <h2 className="font-semibold">{t('config.emptyTitle')}</h2>
      <p className="text-sm text-muted-foreground">
        {readOnly ? t('config.emptyReadOnly') : t('config.emptyDescription')}
      </p>
      <h3 className="text-sm font-semibold">{t('help.title')}</h3>
      <Shortcuts />
    </div>
  );
}
