/**
 * WHAT   Root ESLint entry: applies the shared config from packages/config to the whole repo.
 * TOPIC  Tooling: ESLint flat config.
 */
import { createConfig } from '@atlas/config/eslint';

export default createConfig(import.meta.dirname);
