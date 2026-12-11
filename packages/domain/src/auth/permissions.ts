/**
 * WHAT   Roles, permissions, the role-to-permission table and the session shape.
 * WHY    The UI hides what a role cannot do, and the mock server refuses it with 403.
 *        Both read this one table, so they can never disagree.
 * TOPIC  Authorization: role-based access control (RBAC); `satisfies`.
 * HOW    A role maps to a list of permissions. Code checks permissions, never role names,
 *        so adding a role is one row in the table.
 *        `satisfies Record<Role, ...>` makes TypeScript check that every role has a row,
 *        while keeping the exact literal types of each row.
 * TRADE-OFF  RBAC is simple but coarse. Attribute-based rules (ABAC) are more flexible
 *        but much harder to reason about in a UI.
 * SAY IT "Check permissions, not roles; UI checks are for experience, the server is the real guard."
 * SEE    apps/portal/src/app/guards/RequirePermission.tsx, learn/typescript/satisfies
 */
import { z } from 'zod';

export const ROLES = ['admin', 'marketer', 'analyst', 'viewer'] as const;
export const RoleSchema = z.enum(ROLES);
export type Role = z.infer<typeof RoleSchema>;

export const PERMISSIONS = [
  'customers:read',
  'customers:write',
  'pii:read',
  'identity:read',
  'identity:write',
  'segments:read',
  'segments:write',
  'pipelines:read',
  'pipelines:write',
  'dashboard:read',
  'copilot:use',
  'learn:read',
  'flags:write',
] as const;
export const PermissionSchema = z.enum(PERMISSIONS);
export type Permission = z.infer<typeof PermissionSchema>;

export const ROLE_PERMISSIONS = {
  admin: PERMISSIONS,
  marketer: [
    'customers:read',
    'customers:write',
    'identity:read',
    'segments:read',
    'segments:write',
    'pipelines:read',
    'dashboard:read',
    'copilot:use',
    'learn:read',
  ],
  analyst: [
    'customers:read',
    'pii:read',
    'identity:read',
    'segments:read',
    'pipelines:read',
    'pipelines:write',
    'dashboard:read',
    'learn:read',
  ],
  viewer: ['customers:read', 'segments:read', 'dashboard:read', 'learn:read'],
} as const satisfies Record<Role, readonly Permission[]>;

/**
 * Returns the permissions of a role.
 * @example
 * permissionsFor('viewer'); // ['customers:read', ...]
 */
export function permissionsFor(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

/**
 * True when the list contains the permission.
 * @example
 * hasPermission(session.permissions, 'pii:read');
 */
export function hasPermission(permissions: readonly Permission[], permission: Permission): boolean {
  return permissions.includes(permission);
}

export const UserSchema = z.object({
  id: z.string(),
  name: z.string(),
  role: RoleSchema,
});
export type User = z.infer<typeof UserSchema>;

export const SessionSchema = z.object({
  token: z.string(),
  user: UserSchema,
  permissions: z.array(PermissionSchema),
});
export type Session = z.infer<typeof SessionSchema>;
