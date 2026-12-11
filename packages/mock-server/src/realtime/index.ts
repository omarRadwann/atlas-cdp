/**
 * WHAT   Public surface of the realtime simulator (publish to a topic, force disconnects).
 * TOPIC  Module design. Stage 2 handlers call `publish` to push run progress.
 */
export { publish, disconnectAll, connectionCount } from './simulator.ts';
