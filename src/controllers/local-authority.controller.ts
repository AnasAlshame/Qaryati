import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import {
  localAuthorityService,
  type CreateLocalAuthorityInput,
  type ListLocalAuthoritiesInput,
  type UpdateLocalAuthorityInput,
} from '../services/local-authority.service';
import { sendSuccess } from '../utils/api-response';

export const listGovernorates = async (_req: Request, res: Response) =>
  sendSuccess(res, await localAuthorityService.listGovernorates());

export const listLocalAuthorities = async (req: Request, res: Response) => {
  const result = await localAuthorityService.list(
    req.validated.query as unknown as ListLocalAuthoritiesInput,
  );
  return sendSuccess(res, result.items, { pagination: result.pagination });
};

export const getLocalAuthority = async (req: Request, res: Response) =>
  sendSuccess(res, await localAuthorityService.getById(req.validated.params.id!));

export const createLocalAuthority = async (req: Request, res: Response) => {
  const authority = await localAuthorityService.create(
    req.validated.body as CreateLocalAuthorityInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, authority, { statusCode: 201 });
};

export const updateLocalAuthority = async (req: Request, res: Response) =>
  sendSuccess(
    res,
    await localAuthorityService.update(
      req.validated.params.id!,
      req.validated.body as UpdateLocalAuthorityInput,
      getAuthenticatedActor(req),
    ),
  );

export const deleteLocalAuthority = async (req: Request, res: Response) => {
  await localAuthorityService.delete(req.validated.params.id!, getAuthenticatedActor(req));
  return res.status(204).send();
};
