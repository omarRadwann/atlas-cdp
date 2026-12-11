/**
 * WHAT   Public surface of the mock database: seeded customers, sessions and settings.
 * TOPIC  Module design. Stage 2 handlers import from here (`../db/index.ts`).
 */
export * from './seed.ts';
export * from './customers.ts';
export * from './settings.ts';
export * from './sessions.ts';
