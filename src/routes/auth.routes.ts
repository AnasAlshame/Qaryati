import { Router } from 'express';
import * as controller from '../controllers/auth.controller';
import {
  loginRateLimiter,
  registrationRateLimiter,
} from '../middleware/auth-rate-limit';
import { requireAuthentication } from '../middleware/require-authentication';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  getMeSchema,
  loginSchema,
  registerSchema,
} from '../validators/auth.validator';

export const authRouter = Router();

authRouter.post(
  '/register',
  registrationRateLimiter,
  validateRequest(registerSchema),
  asyncHandler(controller.register),
);

authRouter.post(
  '/login',
  loginRateLimiter,
  validateRequest(loginSchema),
  asyncHandler(controller.login),
);

authRouter.get(
  '/me',
  requireAuthentication,
  validateRequest(getMeSchema),
  asyncHandler(controller.getMe),
);
