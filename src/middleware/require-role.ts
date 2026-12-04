import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error';
import type { RoleCode } from '../models/role.model';

export const requireRole = (
  ...allowedRoles: RoleCode[]
): RequestHandler => {
  return (req, _res, next) => {
    const user = req.authenticatedUser;

    if (!user || !user.isActive) {
      return next(
        new AppError(
          'Authentication required',
          401,
          'UNAUTHORIZED',
        ),
      );
    }

    if (!allowedRoles.includes(user.role as RoleCode)) {
      return next(
        new AppError(
          'Insufficient permissions',
          403,
          'FORBIDDEN',
        ),
      );
    }

    return next();
  };
};
