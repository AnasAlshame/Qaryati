import type { Request, RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/app-error';
import type { AuditActor } from '../interfaces/audit.interface';
import { WRITE_ROLES } from '../interfaces/auth.interface';

/**
 * Write guard for history, heritage and landmark endpoints. It fails closed.
 *
 * The identity comes only from `req.authenticatedUser`, which Person 5's
 * `requireAuthentication` middleware sets after verifying a token. Without it the request
 * is rejected with 401. Inactive accounts also get 401, matching Person 5's `requireRole`.
 * Authenticated users who are not ADMIN or EDITOR get 403.
 */
export const requireWriteAccess: RequestHandler = (req, _res, next) => {
  const user = req.authenticatedUser;
  if (!user?.id || user.isActive === false) return next(new UnauthorizedError());
  if (!WRITE_ROLES.includes(user.role)) return next(new ForbiddenError());
  return next();
};

/** Trusted actor for audit records; never derived from client-supplied input. */
export const getAuthenticatedActor = (req: Request): AuditActor => {
  const user = req.authenticatedUser;
  if (!user?.id) throw new UnauthorizedError();
  return { id: String(user.id), role: user.role };
};
