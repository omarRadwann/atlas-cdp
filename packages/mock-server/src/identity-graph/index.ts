/**
 * WHAT   Helpers of the identity graph mock that tests may use (`@atlas/mock-server/identity-graph`).
 * TOPIC  Module design: a small public surface; test isolation (reset between tests).
 */
export { resetIdentityGraph, personIdAt, getNode, edgesOf } from './graph-store.ts';
