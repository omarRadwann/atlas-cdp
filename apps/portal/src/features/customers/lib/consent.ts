/**
 * WHAT   The list of consent channels, in display order.
 * TOPIC  Deriving a runtime list that the compiler checks against a type.
 * HOW    `satisfies readonly (keyof Consent)[]` fails to compile if a name is misspelled.
 */
import type { Consent } from '@atlas/domain';

/** Consent channels in the order the UI shows them. */
export const CONSENT_CHANNELS = ['email', 'sms', 'ads'] as const satisfies readonly (keyof Consent)[];
