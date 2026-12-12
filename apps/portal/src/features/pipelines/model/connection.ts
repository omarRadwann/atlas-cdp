/**
 * WHAT   The glue between React Flow connections and the domain rule `checkConnection`, plus
 *        a function that turns a rejection into a translated sentence.
 * WHY    React Flow speaks of `source`/`sourceHandle`; the domain speaks of nodes and ports.
 *        The user must also be told WHY a connection is refused, not just see a red line.
 * TOPIC  React Flow: connection validation (`isValidConnection`, `onConnect`); i18n of
 *        discriminated-union errors.
 * HOW    `toAttempt` maps a React Flow `Connection` (or an existing edge) to a
 *        `ConnectionAttempt`. `describeRejection` switches on `reason` and returns an i18n key
 *        and its values. The switch is exhaustive: a new reason fails the compile here.
 * TRADE-OFF  The same check runs three times (hover, drop, server). It is cheap and pure, so we
 *        prefer one rule everywhere over a faster but separate "UI-only" check.
 * SAY IT "isValidConnection decides while the user drags; the same pure rule decides on drop and on the server."
 * SEE    packages/domain/src/pipelines/validate.ts, apps/portal/src/features/pipelines/components/ConnectionLine.tsx
 */
import { assertNever } from '@atlas/domain';
import type { ConnectionAttempt, ConnectionRejection, PortType } from '@atlas/domain/pipelines';
import type { Connection, Edge } from '@xyflow/react';

/**
 * A React Flow connection or edge -> the domain's attempt.
 * @example checkConnection(graph, toAttempt(connection))
 */
export function toAttempt(connection: Connection | Edge): ConnectionAttempt {
  return {
    source: connection.source,
    sourcePort: connection.sourceHandle ?? null,
    target: connection.target,
    targetPort: connection.targetHandle ?? null,
  };
}

/** A translation key and its values. Components call `t(message.key, message.values)`. */
export interface Message {
  readonly key: string;
  readonly values?: Record<string, string>;
}

/**
 * Explains a rejected connection.
 * @example
 * const m = describeRejection(r.error, (type) => t(`ports.${type}`));
 * t(m.key, m.values); // "Segment store accepts profiles, not events."
 */
export function describeRejection(rejection: ConnectionRejection, portName: (type: PortType) => string): Message {
  switch (rejection.reason) {
    case 'same-node':
      return { key: 'connection.sameNode' };
    case 'unknown-node':
    case 'unknown-port':
      return { key: 'connection.unknownPort' };
    case 'type-mismatch':
      return {
        key: 'connection.typeMismatch',
        values: { from: portName(rejection.from), accepts: rejection.accepts.map(portName).join(' / ') },
      };
    case 'input-occupied':
      return { key: 'connection.inputOccupied' };
    case 'duplicate':
      return { key: 'connection.duplicate' };
    case 'cycle':
      return { key: 'connection.cycle' };
    default:
      return assertNever(rejection);
  }
}
