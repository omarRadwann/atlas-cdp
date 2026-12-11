/**
 * WHAT   Feature flag keys and the `FeatureFlag` shape.
 * WHY    Flags let us ship code that is switched off, and turn it on without a deploy.
 * TOPIC  Feature flags; deriving a union type from a constant array.
 * HOW    `FLAG_KEYS` is a readonly tuple. `(typeof FLAG_KEYS)[number]` turns it into the union
 *        `'copilot' | 'identity-canvas' | ...`, so a typo in a flag name does not compile.
 * TRADE-OFF  A fixed list means a code change to add a flag; a free string would allow
 *        server-only flags but loses type safety.
 * SAY IT "Flags are data from the server, but their keys are a typed union in the client."
 * SEE    apps/portal/src/app/guards/RequireFlag.tsx
 */
import { z } from 'zod';

export const FLAG_KEYS = ['copilot', 'identity-canvas', 'pipeline-run', 'segment-wizard', 'brand-theming'] as const;
export const FlagKeySchema = z.enum(FLAG_KEYS);
export type FlagKey = z.infer<typeof FlagKeySchema>;

export const FeatureFlagSchema = z.object({
  key: FlagKeySchema,
  enabled: z.boolean(),
  description: z.string(),
});
export type FeatureFlag = z.infer<typeof FeatureFlagSchema>;

export const FeatureFlagListSchema = z.array(FeatureFlagSchema);
