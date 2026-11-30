
import { AppError } from '../errors/app-error';
import { getJwtSecret } from '../config/jwt-secret';
import { authService } from '../services/auth.service';
import { verifyAccessToken } from '../utils/access-token';
import { asyncHandler } from '../utils/async-handler';

const unauthorized = (): AppError =>
  new AppError(
    'Authentication required',
    401,
    'UNAUTHORIZED',
  );

export const requireAuthentication = asyncHandler(
  async (req, _res, next) => {
    const authorization = req.header('authorization');

    if (!authorization) {
      throw unauthorized();
    }

    const match = authorization.match(
      /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i,
    );

    if (!match?.[1]) {
      throw unauthorized();
    }

    const userId = verifyAccessToken(
      match[1],
      getJwtSecret(),
    );

    if (!userId) {
      throw unauthorized();
    }

    const user = await authService.getProfile(userId);

    req.authenticatedUser = user;

    next();
  },
);
