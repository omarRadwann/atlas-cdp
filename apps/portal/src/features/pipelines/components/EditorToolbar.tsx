/**
 * WHAT   The editor toolbar: back, pipeline name, undo/redo, copy/paste/delete, tidy up (layout),
 *        export/import, save status and Save, Run, and a demo "teammate edit" action.
 * WHY    Every canvas action needs a visible, labelled control, not only a shortcut.
 * TOPIC  Toolbars with icon buttons (accessible names); `role="toolbar"`; file input; strategy
 *        menus; status text with `aria-live`.
 * HOW    The toolbar subscribes only to flags it shows (`canUndo`, `undoLabel`, selection count),
 *        so a drag does not re-render it. Long-running work (save, run, layout) is passed in
 *        as callbacks from the editor, which owns those hooks.
 * TRADE-OFF  Many buttons in one row; on small screens it wraps. A menu would save space but
 *        hide actions one more click away.
 * SAY IT "Every shortcut has a labelled button too; icon-only buttons always get an accessible name."
 * SEE    apps/portal/src/features/pipelines/components/PipelineEditor.tsx
 */
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
  IconButton,
  Input,
} from '@atlas/ui';
import type { LayoutStrategy } from '@atlas/domain/pipelines';
import {
  ArrowLeft,
  ClipboardPaste,
  Copy,
  Download,
  Ellipsis,
  LoaderCircle,
  Network,
  Play,
  Redo2,
  Save,
  Trash,
  Undo2,
  Upload,
} from 'lucide-react';
import { useRef, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { SaveStatus } from '../hooks/useAutosave.ts';
import { useValidation } from '../hooks/useValidation.ts';
import { LAYOUT_STRATEGIES } from '../layout/dagre-strategy.ts';
import { selectSelectedIds, useEditorActions, useEditorStore } from '../store.ts';

export interface EditorToolbarProps {
  readonly status: SaveStatus;
  readonly onSave: () => void;
  readonly onRun: () => void;
  readonly running: boolean;
  /** False when the `pipeline-run` flag is off. */
  readonly runEnabled: boolean;
  readonly onLayout: (strategy: LayoutStrategy) => void;
  readonly onExport: () => void;
  readonly onImport: (file: File) => void;
  readonly onCopy: () => void;
  readonly onPaste: () => void;
  readonly onSimulateEdit: () => void;
}

const STATUS_TONE: Record<SaveStatus, 'neutral' | 'success' | 'warning' | 'danger' | 'primary'> = {
  saved: 'success',
  dirty: 'warning',
  saving: 'primary',
  error: 'danger',
  conflict: 'danger',
  'read-only': 'neutral',
};

/**
 * The editor toolbar.
 * @example <EditorToolbar status={status} onSave={save} ... />
 */
export function EditorToolbar(props: EditorToolbarProps) {
  const { t } = useTranslation('pipelines');
  const actions = useEditorActions();
  const name = useEditorStore((s) => s.name);
  const formKey = useEditorStore((s) => s.formKey);
  const readOnly = useEditorStore((s) => s.readOnly);
  const canUndo = useEditorStore((s) => s.canUndo);
  const canRedo = useEditorStore((s) => s.canRedo);
  const undoLabel = useEditorStore((s) => s.undoLabel);
  const hasSelection = useEditorStore((s) => selectSelectedIds(s) !== '' || s.edges.some((e) => e.selected));
  const hasClipboard = useEditorStore((s) => s.clipboard !== null);
  const runStatus = useEditorStore((s) => s.run?.status);
  const { issues, runnable } = useValidation();
  const fileInput = useRef<HTMLInputElement>(null);

  const onFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset, so choosing the same file again still fires `change`.
    event.target.value = '';
    if (file) props.onImport(file);
  };

  const errorCount = issues.filter((issue) => issue.severity === 'error').length;
  const runBlocked = !runnable || !props.runEnabled || runStatus === 'running';

  return (
    <div role="toolbar" aria-label={t('toolbar.label')} className="flex flex-wrap items-center gap-2 border-b p-2">
      <Button asChild variant="ghost" size="sm">
        <Link to="/pipelines">
          <ArrowLeft aria-hidden className="rtl:-scale-x-100" />
          {t('toolbar.back')}
        </Link>
      </Button>

      <label htmlFor="pipeline-name" className="sr-only">
        {t('toolbar.name')}
      </label>
      <Input
        id="pipeline-name"
        key={`name-${String(formKey)}`}
        defaultValue={name}
        maxLength={80}
        disabled={readOnly}
        className="h-8 w-56"
        onChange={(event) => {
          const next = event.target.value.trim();
          if (next) actions.renamePipeline(next);
        }}
      />

      {readOnly ? (
        <Badge tone="neutral">{t('toolbar.readOnly')}</Badge>
      ) : (
        <>
          <div className="flex items-center gap-1" role="group" aria-label={t('toolbar.history')}>
            <IconButton
              size="sm"
              label={undoLabel ? t('toolbar.undoWhat', { action: t(undoLabel) }) : t('toolbar.undo')}
              icon={<Undo2 />}
              mirrorInRtl
              disabled={!canUndo}
              onClick={actions.undo}
            />
            <IconButton
              size="sm"
              label={t('toolbar.redo')}
              icon={<Redo2 />}
              mirrorInRtl
              disabled={!canRedo}
              onClick={actions.redo}
            />
          </div>
          <div className="flex items-center gap-1" role="group" aria-label={t('toolbar.edit')}>
            <IconButton
              size="sm"
              label={t('toolbar.copy')}
              icon={<Copy />}
              disabled={!hasSelection}
              onClick={props.onCopy}
            />
            <IconButton
              size="sm"
              label={t('toolbar.paste')}
              icon={<ClipboardPaste />}
              disabled={!hasClipboard}
              onClick={props.onPaste}
            />
            <IconButton
              size="sm"
              label={t('toolbar.delete')}
              icon={<Trash />}
              disabled={!hasSelection}
              onClick={actions.deleteSelection}
            />
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="outline">
                <Network aria-hidden />
                {t('toolbar.tidy')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuLabel>{t('toolbar.layoutWith')}</DropdownMenuLabel>
              {LAYOUT_STRATEGIES.map((strategy) => (
                <DropdownMenuItem
                  key={strategy.id}
                  onSelect={() => {
                    props.onLayout(strategy);
                  }}
                >
                  {t(`layout.${strategy.id}`)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}

      <div className="flex items-center gap-1" role="group" aria-label={t('toolbar.file')}>
        <IconButton size="sm" label={t('toolbar.export')} icon={<Download />} onClick={props.onExport} />
        {readOnly ? null : (
          <>
            <IconButton
              size="sm"
              label={t('toolbar.import')}
              icon={<Upload />}
              onClick={() => fileInput.current?.click()}
            />
            <input
              ref={fileInput}
              type="file"
              accept="application/json,.json"
              className="hidden"
              tabIndex={-1}
              aria-hidden
              onChange={onFile}
            />
          </>
        )}
      </div>

      <div className="ms-auto flex flex-wrap items-center gap-2">
        <span role="status" className="flex items-center gap-1 text-xs">
          <Badge tone={STATUS_TONE[props.status]}>{t(`save.${props.status}`)}</Badge>
        </span>
        {readOnly ? null : (
          <Button
            size="sm"
            variant="outline"
            onClick={props.onSave}
            disabled={props.status === 'saved' || props.status === 'saving'}
          >
            <Save aria-hidden />
            {t('toolbar.save')}
          </Button>
        )}
        {readOnly ? null : (
          <Button
            size="sm"
            onClick={props.onRun}
            disabled={runBlocked || props.running}
            aria-describedby="run-blocked-reason"
          >
            {props.running || runStatus === 'running' ? (
              <LoaderCircle aria-hidden className="animate-spin motion-reduce:animate-none" />
            ) : (
              <Play aria-hidden className="rtl:-scale-x-100" />
            )}
            {t('toolbar.run')}
          </Button>
        )}
        <span id="run-blocked-reason" className="sr-only">
          {!props.runEnabled ? t('toolbar.runOff') : !runnable ? t('toolbar.runBlocked', { count: errorCount }) : ''}
        </span>
        {readOnly ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton size="sm" label={t('toolbar.more')} icon={<Ellipsis />} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={props.onSimulateEdit}>{t('toolbar.simulateEdit')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
