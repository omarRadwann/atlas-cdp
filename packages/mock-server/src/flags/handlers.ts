/**
 * WHAT   Mock endpoints for feature flags: GET `/api/flags` and PATCH `/api/flags/:key`.
 * WHY    The portal reads flags at start-up to hide unfinished features; admins can flip them.
 * TOPIC  MSW handlers with path params; validation at the boundary.
 * HOW    GET is public. PATCH needs `flags:write` (only admins) and a body `{ enabled }`.
 *        The `:key` param is validated with the domain's FlagKey schema.
 * SAY IT "Path params and bodies are untrusted input; the server validates both."
 * SEE    packages/mock-server/src/flags/store.ts, apps/portal/src/app/store/flags-slice.ts
 * TRADE-OFF  Flag values per user or per percentage need a richer model; global on/off is enough here.
 */
import { FlagKeySchema } from '@atlas/domain';
import { HttpResponse, http, type AnyHandler } from 'msw';
import { z } from 'zod';
import { apiRoute, errorResponse } from '../middleware/api-route.ts';
import { listFlags, setFlag } from './store.ts';

const PatchFlagSchema = z.object({ enabled: z.boolean() });

export const handlers: AnyHandler[] = [
  http.get(
    '*/api/flags',
    apiRoute({ permission: null }, () => HttpResponse.json(listFlags())),
  ),
  http.patch<{ key: string }>(
    '*/api/flags/:key',
    apiRoute<{ key: string }>({ permission: 'flags:write' }, async ({ params, request }) => {
      const key = FlagKeySchema.safeParse(params.key);
      if (!key.success) return errorResponse(404, 'not_found', `Unknown flag "${params.key}".`);
      const body = PatchFlagSchema.safeParse(await request.json().catch(() => null));
      if (!body.success) return errorResponse(400, 'bad_request', 'Body must be { enabled: boolean }.');
      return HttpResponse.json(setFlag(key.data, body.data.enabled));
    }),
  ),
];
