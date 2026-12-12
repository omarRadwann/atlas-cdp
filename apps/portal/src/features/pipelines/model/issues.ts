/**
 * WHAT   Turns a validation issue into a translation key and values ("Filter needs an input on 'in'").
 * WHY    The domain returns data (a discriminated union); the UI decides the words, in two languages.
 * TOPIC  Discriminated unions + exhaustive switch; separating rules (domain) from wording (UI).
 * HOW    One `case` per issue code. `assertNever` in `default` turns a forgotten new code into a
 *        compile error, so no issue can ever render as a blank line.
 * TRADE-OFF  A message per code is more typing than `JSON.stringify(issue)`, but users read sentences.
 * SAY IT "The domain returns error data; the UI owns the words."
 * SEE    packages/domain/src/pipelines/validate.ts, apps/portal/src/features/pipelines/components/ValidationPanel.tsx
 */
import { assertNever } from '@atlas/domain';
import type { PortType, ValidationIssue } from '@atlas/domain/pipelines';
import type { Message } from './connection.ts';

/**
 * Describes an issue for display.
 * @example
 * const m = describeIssue(issue, (id) => labels.get(id) ?? id, (p) => t(`ports.${p}`), (p) => t(`portNames.${p}`));
 * t(m.key, m.values);
 */
export function describeIssue(
  issue: ValidationIssue,
  labelOf: (nodeId: string) => string,
  portType: (type: PortType) => string,
  portName: (portId: string) => string,
): Message {
  switch (issue.code) {
    case 'empty-pipeline':
      return { key: 'issues.emptyPipeline' };
    case 'no-destination':
      return { key: 'issues.noDestination' };
    case 'cycle':
      return { key: 'issues.cycle', values: { nodes: issue.nodeIds.map(labelOf).join(', ') } };
    case 'dangling-edge':
      return { key: 'issues.danglingEdge' };
    case 'type-mismatch':
      return {
        key: 'issues.typeMismatch',
        values: {
          node: labelOf(issue.nodeId),
          from: portType(issue.from),
          accepts: issue.accepts.map(portType).join(' / '),
        },
      };
    case 'missing-input':
      return { key: 'issues.missingInput', values: { node: labelOf(issue.nodeId), port: portName(issue.port) } };
    case 'too-many-inputs':
      return { key: 'issues.tooManyInputs', values: { node: labelOf(issue.nodeId), port: portName(issue.port) } };
    case 'invalid-config':
      return { key: 'issues.invalidConfig', values: { node: labelOf(issue.nodeId), fields: issue.fields.join(', ') } };
    case 'dead-end':
      return { key: 'issues.deadEnd', values: { node: labelOf(issue.nodeId) } };
    case 'duplicate-path':
      return {
        key: 'issues.duplicatePath',
        values: { node: labelOf(issue.nodeId), destination: labelOf(issue.destinationId), paths: String(issue.paths) },
      };
    default:
      return assertNever(issue);
  }
}
