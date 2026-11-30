import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import {
  userAdminService,
  type ListUsersInput,
  type UpdateUserAccessInput,
} from '../services/user-admin.service';
import { sendSuccess } from '../utils/api-response';

export const listUsers = async (req: Request, res: Response) => {
  const result = await userAdminService.list(req.validated.query as unknown as ListUsersInput);
  return sendSuccess(res, result.users, { pagination: result.pagination });
};

export const updateUserAccess = async (req: Request, res: Response) =>
  sendSuccess(
    res,
    await userAdminService.updateAccess(
      req.validated.params.id!,
      req.validated.body as UpdateUserAccessInput,
      getAuthenticatedActor(req),
    ),
  );
