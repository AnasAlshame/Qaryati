import { Router } from 'express';
import * as controller from '../controllers/user.controller';
import { requireAdmin } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import { listUsersSchema, updateUserAccessSchema } from '../validators/user.validator';

export const userRouter = Router();

userRouter.get('/', requireAdmin, validateRequest(listUsersSchema), asyncHandler(controller.listUsers));
userRouter.patch(
  '/:id',
  requireAdmin,
  validateRequest(updateUserAccessSchema),
  asyncHandler(controller.updateUserAccess),
);
