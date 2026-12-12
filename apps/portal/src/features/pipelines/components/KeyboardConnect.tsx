/**
 * WHAT   A small form to connect the selected node's output to another node's input, without a mouse.
 * WHY    Dragging a line between two handles is a pointer-only gesture. Keyboard and screen
 *        reader users need another way to do the same thing (WCAG 2.1.1 Keyboard).
 * TOPIC  Accessibility: a keyboard path for every pointer action; React Flow connection
 *        validation reused outside the canvas.
 * HOW    Pick the output port (if the node has several), the target node and its input port,
 *        then "Connect". The store's `connect` runs the SAME `checkConnection` as a drag on the
 *        canvas, so the rules and the error messages are identical. A refusal is shown in a
 *        `role="alert"` element, so a screen reader announces it.
 * TRADE-OFF  Only "from this node to another" is offered. Connecting INTO the selected node is
 *        done from the other node; that halves the UI with no loss of power.
 * SAY IT "The keyboard path calls the same validated action as the drag, so both follow one rule."
 * SEE    apps/portal/src/features/pipelines/store.ts (connect), apps/portal/src/features/pipelines/model/connection.ts
 */
import { getNodeKindSpec, isNodeKind, type PortType } from '@atlas/domain/pipelines';
import { Button, FormField, Select } from '@atlas/ui';
import { Link } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { describeRejection, type Message } from '../model/connection.ts';
import { useEditorActions, useEditorStore } from '../store.ts';

/**
 * Keyboard-friendly "connect to" form for one node.
 * @example <KeyboardConnect nodeId="n_web" />
 */
export function KeyboardConnect({ nodeId }: { nodeId: string }) {
  const { t } = useTranslation('pipelines');
  const { connect, clearRejection } = useEditorActions();
  // Only ids, labels and kinds: a drag (positions only) does not re-render this form.
  const others = useEditorStore(
    useShallow((s) => s.nodes.filter((n) => n.id !== nodeId).map((n) => `${n.id}|${n.data.kind}|${n.data.label}`)),
  );
  const kind = useEditorStore((s) => s.nodes.find((n) => n.id === nodeId)?.data.kind);
  const [outputPort, setOutputPort] = useState('out');
  const [targetId, setTargetId] = useState<string | undefined>(undefined);
  const [targetPort, setTargetPort] = useState<string | undefined>(undefined);
  const [message, setMessage] = useState<Message | null>(null);
  const [done, setDone] = useState(false);

  if (!kind) return null;
  const outputs = getNodeKindSpec(kind).outputs;
  if (outputs.length === 0) return <p className="text-xs text-muted-foreground">{t('connect.noOutputs')}</p>;

  const targets = others.map((entry) => {
    const [id = '', targetKind = '', ...label] = entry.split('|');
    return { id, kind: targetKind, label: label.join('|') };
  });
  const target = targets.find((candidate) => candidate.id === targetId);
  const targetInputs =
    target && isNodeKind(target.kind) ? getNodeKindSpec(target.kind).inputs.map((port) => port.id) : [];
  const chosenInput = targetPort ?? targetInputs[0];

  const onConnect = () => {
    if (!targetId || !chosenInput) return;
    const result = connect({ source: nodeId, sourcePort: outputPort, target: targetId, targetPort: chosenInput });
    if (result.ok) {
      setMessage(null);
      setDone(true);
    } else {
      setDone(false);
      // The reason is shown right here, next to the focused button. Clear the canvas banner so a
      // screen reader does not announce the same refusal twice.
      clearRejection();
      setMessage(describeRejection(result.error, (type: PortType) => t(`ports.${type}`)));
    }
  };

  return (
    <fieldset className="grid gap-2 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{t('connect.title')}</legend>
      {outputs.length > 1 ? (
        <FormField label={t('connect.output')}>
          {(control) => (
            <Select
              {...control}
              value={outputPort}
              onValueChange={setOutputPort}
              options={outputs.map((port) => ({ value: port.id, label: t(`portNames.${port.id}`) }))}
            />
          )}
        </FormField>
      ) : null}
      <FormField label={t('connect.target')}>
        {(control) => (
          <Select
            {...control}
            // An empty string (not undefined) keeps Radix Select controlled while showing the placeholder.
            value={targetId ?? ''}
            placeholder={t('connect.chooseNode')}
            onValueChange={(id) => {
              setTargetId(id);
              setTargetPort(undefined);
              setMessage(null);
              setDone(false);
            }}
            options={targets.map((candidate) => ({ value: candidate.id, label: candidate.label }))}
          />
        )}
      </FormField>
      {targetInputs.length > 1 ? (
        <FormField label={t('connect.input')}>
          {(control) => (
            <Select
              {...control}
              value={chosenInput}
              onValueChange={setTargetPort}
              options={targetInputs.map((port) => ({ value: port, label: t(`portNames.${port}`) }))}
            />
          )}
        </FormField>
      ) : null}
      <Button size="sm" variant="outline" onClick={onConnect} disabled={!targetId || !chosenInput}>
        <Link aria-hidden />
        {t('connect.submit')}
      </Button>
      {message ? (
        <p role="alert" className="text-xs text-danger">
          {t(message.key, { ...message.values })}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-xs text-success">
          {t('connect.done')}
        </p>
      ) : null}
    </fieldset>
  );
}
