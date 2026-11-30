import type { Request } from 'express';
import { UnauthorizedError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';

/**
 * Trusted actor for audit records.
 *
 * It is read only from `req.authenticatedUser`, which `requireAuthentication` sets
 * after verifying the JWT and reloading the user from the database. It is never
 * derived from body, query or header input. Routes must mount an `access-policy`
 * chain before any controller that calls this function. If they don't, it fails
 * closed with 401.
 */
export const getAuthenticatedActor = (req: Request): AuditActor => {
  const user = req.authenticatedUser;
  if (!user?.id || user.isActive === false) throw new UnauthorizedError();
  return { id: String(user.id), role: user.role };
};
