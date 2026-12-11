/**
 * WHAT   Mock endpoints for signing in: POST, GET and DELETE `/api/session`.
 * WHY    The portal needs a session with a role to show role-based navigation.
 * TOPIC  MSW request handlers; REST endpoint design.
 * HOW    POST takes `{ role }` (no password: this is a demo) and returns a session with a token.
 *        GET returns the session for the bearer token, or 401.
 *        DELETE is sign-out; with stateless tokens there is nothing to forget, so it returns 204.
 * TRADE-OFF  No password and an unsigned token: fine for a public demo, never for real use.
 * SAY IT "The mock layer is a real API contract; swapping it for a server changes one base URL."
 * SEE    packages/mock-server/src/db/sessions.ts, apps/portal/src/app/store/session-slice.ts
 */
import { RoleSchema } from '@atlas/domain';
import { HttpResponse, http, type AnyHandler } from 'msw';
import { z } from 'zod';
import { createSession } from '../db/sessions.ts';
import { apiRoute, errorResponse } from '../middleware/api-route.ts';

const SignInBodySchema = z.object({ role: RoleSchema });

export const handlers: AnyHandler[] = [
  http.post(
    '*/api/session',
    apiRoute({ permission: null }, async ({ request }) => {
      const body = SignInBodySchema.safeParse(await request.json().catch(() => null));
      if (!body.success) return errorResponse(400, 'bad_request', 'Body must be { role }.');
      return HttpResponse.json(createSession(body.data.role), { status: 201 });
    }),
  ),
  http.get(
    '*/api/session',
    apiRoute({ permission: null }, ({ session }) =>
      session ? HttpResponse.json(session) : errorResponse(401, 'unauthenticated', 'No session.'),
    ),
  ),
  http.delete(
    '*/api/session',
    apiRoute({ permission: null }, () => new HttpResponse(null, { status: 204 })),
  ),
];
