
import type { Request, Response } from 'express';
import { AppError } from '../errors/app-error';
import { getJwtSecret } from '../config/jwt-secret';
import {
  authService,
  type LoginInput,
  type RegisterInput,
} from '../services/auth.service';
import { signAccessToken } from '../utils/access-token';
import { sendSuccess } from '../utils/api-response';

const TOKEN_EXPIRES_IN_SECONDS = 900;

export const register = async (
  req: Request,
  res: Response,
) => {
  const user = await authService.register(
    req.validated.body as RegisterInput,
  );

  return sendSuccess(res, user, {
    statusCode: 201,
  });
};

export const login = async (
  req: Request,
  res: Response,
) => {
  const user = await authService.authenticateCredentials(
    req.validated.body as LoginInput,
  );

  const accessToken = signAccessToken(
    user.id,
    getJwtSecret(),
  );

  res.setHeader('Cache-Control', 'no-store');

  return sendSuccess(res, {
    user,
    accessToken,
    tokenType: 'Bearer',
    expiresIn: TOKEN_EXPIRES_IN_SECONDS,
  });
};

export const getMe = async (
  req: Request,
  res: Response,
) => {
  if (!req.authenticatedUser) {
    throw new AppError(
      'Authentication required',
      401,
      'UNAUTHORIZED',
    );
  }

  return sendSuccess(res, req.authenticatedUser);
};
