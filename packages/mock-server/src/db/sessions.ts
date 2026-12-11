/**
 * WHAT   Fake sign-in tokens: create one for a role, and read the role back from a request.
 * WHY    The mock server must know who is calling, to enforce permissions with 403.
 * TOPIC  Authentication vs authorization; bearer tokens.
 * HOW    The token is base64 JSON `{ userId, name, role }`. The client sends it in the
 *        `Authorization: Bearer <token>` header. Because the token carries the role, the
 *        session survives a page reload without server memory.
 * TRADE-OFF  The token is NOT signed, so anyone can forge it. A real server signs tokens
 *        (for example a JWT with a secret) and checks the signature. This is a demo with no secrets.
 * SAY IT "Authentication says who you are; authorization says what you may do. The server enforces both."
 * SEE    packages/mock-server/src/session/handlers.ts
 */
import { RoleSchema, permissionsFor, type Session } from '@atlas/domain';
import { z } from 'zod';

const TokenPayloadSchema = z.object({ userId: z.string(), name: z.string(), role: RoleSchema });

const DEMO_NAMES = {
  admin: 'Dana Admin',
  marketer: 'Majid Marketer',
  analyst: 'Aisha Analyst',
  viewer: 'Victor Viewer',
} as const;

/**
 * Creates a session for a role.
 * @example createSession('analyst').token
 */
export function createSession(role: z.infer<typeof RoleSchema>): Session {
  const user = { id: `usr_${role}`, name: DEMO_NAMES[role], role };
  const token = btoa(JSON.stringify({ userId: user.id, name: user.name, role }));
  return { token, user, permissions: [...permissionsFor(role)] };
}

/**
 * Reads the session from the `Authorization` header, or null when missing or invalid.
 * @example const session = sessionFromRequest(request);
 */
export function sessionFromRequest(request: Request): Session | null {
  const header = request.headers.get('authorization');
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length);
  try {
    const payload = TokenPayloadSchema.parse(JSON.parse(atob(token)));
    return {
      token,
      user: { id: payload.userId, name: payload.name, role: payload.role },
      permissions: [...permissionsFor(payload.role)],
    };
  } catch {
    return null;
  }
}
