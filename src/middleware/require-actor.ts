import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../errors/app-error';

/**
 * Fails closed when no trusted identity is present.
 *
 * The actor comes only from `req.user`, which Person 5's authentication middleware is
 * expected to set after verifying a token. Until that middleware is mounted, write
 * endpoints guarded by this return 401 rather than accepting an unverified actor.
 */
export const requireActor: RequestHandler = (req, _res, next) => {
  if (!req.user?.id) return next(new UnauthorizedError());
  return next();
};
