/**
 * WHAT   The developer-settings contract: latency, error rate, live event rate, drop rate.
 * WHY    The portal's dev panel and the mock back end must agree on this shape. Keeping it in
 *        the domain package means the app never imports mock-server code.
 * TOPIC  Shared contracts between client and server; zod.
 * HOW    The mock server validates PUT bodies with it; the app parses responses with it.
 * SEE    packages/mock-server/src/db/settings.ts, apps/portal/src/shell/DevPanel.tsx
 * TRADE-OFF  The domain package now knows a dev-only shape; the alternative (the app importing mock code) is worse.
 * SAY IT "Put shared contracts in a neutral package that both sides import."
 */
import { z } from 'zod';

export const DevSettingsSchema = z.object({
  latencyMinMs: z.number().int().min(0).max(10_000),
  latencyMaxMs: z.number().int().min(0).max(10_000),
  /** Chance (0-1) that any API call fails with a 500. */
  errorRate: z.number().min(0).max(1),
  /** Live events per second on the WebSocket (1-500). */
  eventRate: z.number().int().min(1).max(500),
  /** Chance (0-1) that a live event is "lost" (its seq is used but it is not sent). */
  dropRate: z.number().min(0).max(1),
});
export type DevSettings = z.infer<typeof DevSettingsSchema>;

export const DEFAULT_DEV_SETTINGS: DevSettings = {
  latencyMinMs: 150,
  latencyMaxMs: 600,
  errorRate: 0,
  eventRate: 20,
  dropRate: 0,
};
