/**
 * WHAT   The core customer data model: `Customer`, `Identifier` and `CustomerEvent`, with zod schemas.
 * WHY    A CDP is about one person seen through many identifiers (email, phone, device...).
 *        Every feature reads these shapes, so they live in the shared, pure domain package.
 * TOPIC  zod: schema as the single source of types; discriminated unions.
 * HOW    We write the zod schema once and derive the TypeScript type with `z.infer`.
 *        `Identifier` is a discriminated union on `type`; a `device` has an extra `platform`.
 *        The network gives us `unknown`; `CustomerSchema.parse` turns it into a typed value.
 * TRADE-OFF  Types derived from schemas can be harder to read in hovers than hand-written
 *        interfaces. In return the run-time check and the type can never drift apart.
 * SAY IT "The schema is the contract: one definition gives both the run-time check and the static type."
 * SEE    packages/mock-server/src/db/customers.ts, learn/typescript/discriminated-unions
 */
import { z } from 'zod';
import { CustomerIdSchema, IdentityNodeIdSchema } from '../core/brand.ts';

export const CUSTOMER_TIERS = ['bronze', 'silver', 'gold', 'platinum'] as const;
export const CustomerTierSchema = z.enum(CUSTOMER_TIERS);
export type CustomerTier = z.infer<typeof CustomerTierSchema>;

export const IDENTIFIER_TYPES = ['email', 'phone', 'device', 'cookie', 'loyaltyId'] as const;
export type IdentifierType = (typeof IDENTIFIER_TYPES)[number];

const identifierBase = {
  id: IdentityNodeIdSchema,
  value: z.string().min(1),
  firstSeenAt: z.iso.datetime(),
};

/** One way to recognise a person. `type` is the discriminant. */
export const IdentifierSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('email'), ...identifierBase }),
  z.object({ type: z.literal('phone'), ...identifierBase }),
  z.object({
    type: z.literal('device'),
    ...identifierBase,
    platform: z.enum(['ios', 'android', 'web']),
  }),
  z.object({ type: z.literal('cookie'), ...identifierBase }),
  z.object({ type: z.literal('loyaltyId'), ...identifierBase }),
]);
export type Identifier = z.infer<typeof IdentifierSchema>;

export const ConsentSchema = z.object({
  email: z.boolean(),
  sms: z.boolean(),
  ads: z.boolean(),
});
export type Consent = z.infer<typeof ConsentSchema>;

export const CustomerSchema = z.object({
  id: CustomerIdSchema,
  firstName: z.string(),
  lastName: z.string(),
  email: z.string(),
  phone: z.string(),
  city: z.string(),
  country: z.string(),
  tier: CustomerTierSchema,
  lifetimeValue: z.number().nonnegative(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  consent: ConsentSchema,
  tags: z.array(z.string()),
  identifiers: z.array(IdentifierSchema),
});
export type Customer = z.infer<typeof CustomerSchema>;

export const EVENT_TYPES = ['page_view', 'add_to_cart', 'purchase', 'email_open', 'app_open', 'sign_up'] as const;
export const EventTypeSchema = z.enum(EVENT_TYPES);
export type EventType = z.infer<typeof EventTypeSchema>;

export const CHANNELS = ['web', 'mobile', 'email', 'store'] as const;
export const ChannelSchema = z.enum(CHANNELS);
export type Channel = z.infer<typeof ChannelSchema>;

export const CustomerEventSchema = z.object({
  id: z.string(),
  customerId: CustomerIdSchema,
  type: EventTypeSchema,
  channel: ChannelSchema,
  city: z.string(),
  occurredAt: z.iso.datetime(),
  /** Free-form extra data, e.g. `{ amount: 120, currency: 'AED' }` for a purchase. */
  properties: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});
export type CustomerEvent = z.infer<typeof CustomerEventSchema>;

/** Masks an email for roles without `pii:read`. @example maskEmail('sara@x.test') // 's***@x.test' */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  return `${email.slice(0, 1)}***${email.slice(at)}`;
}

/** Masks a phone number, keeping the last two digits. @example maskPhone('+971 50 123 4567') // '•••• 67' */
export function maskPhone(phone: string): string {
  return `•••• ${phone.slice(-2)}`;
}
