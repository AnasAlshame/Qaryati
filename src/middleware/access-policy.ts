import type { RequestHandler } from 'express';
import type { RoleCode } from '../models/role.model';
import { requireAuthentication } from './require-authentication';
import { requireRole } from './require-role';

/**
 * System-wide access policy (see docs/SECURITY_ACCESS_CONTROL.md).
 *
 * Every protected route uses one of these chains, so authentication always runs
 * before authorization, and both run before validation, controllers and audit actor
 * extraction. `requireAuthentication` verifies the JWT and reloads the user (role and
 * active status) from the database. Role or status changes therefore apply to the next
 * request, and nothing about the actor is ever taken from client input.
 */
export const authorize = (...allowedRoles: RoleCode[]): RequestHandler[] => {
  if (allowedRoles.length === 0) {
    throw new Error('authorize() requires at least one role');
  }
  return [requireAuthentication, requireRole(...allowedRoles)];
};

/** Content curation: create, update and delete village knowledge records. */
export const requireEditor: RequestHandler[] = authorize('ADMIN', 'EDITOR');

/** Destructive or system-level operations, such as deleting a whole village and all its data. */
export const requireAdmin: RequestHandler[] = authorize('ADMIN');
