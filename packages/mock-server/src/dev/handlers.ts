/**
 * WHAT   Dev-panel endpoints: GET/PUT `/api/dev/settings` and POST `/api/dev/disconnect`.
 * WHY    The portal's dev panel changes latency, error rate and event rate through the API,
 *        so the app never imports mock internals and stays "unaware" it is mocked.
 * TOPIC  MSW handlers; chaos testing controls.
 * HOW    Settings are validated with zod. These endpoints have no latency and no auth so
 *        they always work, even when the error rate is 100%.
 * SEE    packages/mock-server/src/db/settings.ts, apps/portal/src/shell/DevPanel.tsx
 * TRADE-OFF  Unauthenticated dev endpoints would be a hole on a real server; this one runs only in the browser.
 * SAY IT "Control the mock through its API, so the app never imports mock code."
 */
import { HttpResponse, http, type AnyHandler } from 'msw';
import { getSettings, MockSettingsSchema, updateSettings } from '../db/settings.ts';
import { apiRoute, errorResponse } from '../middleware/api-route.ts';
import { disconnectAll } from '../realtime/simulator.ts';

const devRoute = { permission: null, noLatency: true } as const;

export const handlers: AnyHandler[] = [
  http.get(
    '*/api/dev/settings',
    apiRoute(devRoute, () => HttpResponse.json(getSettings())),
  ),
  http.put(
    '*/api/dev/settings',
    apiRoute(devRoute, async ({ request }) => {
      const body = MockSettingsSchema.partial().safeParse(await request.json().catch(() => null));
      if (!body.success) return errorResponse(400, 'bad_request', body.error.message);
      // WHY strip undefined: exactOptionalPropertyTypes treats "missing" and "undefined" differently.
      const patch = Object.fromEntries(Object.entries(body.data).filter(([, v]) => v !== undefined));
      return HttpResponse.json(updateSettings(patch));
    }),
  ),
  http.post(
    '*/api/dev/disconnect',
    apiRoute(devRoute, () => HttpResponse.json({ closed: disconnectAll() })),
  ),
];
