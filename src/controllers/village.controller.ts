import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import { villageService } from '../services/village.service';
import { sendSuccess } from '../utils/api-response';
import type {
  CreateVillageInput,
  ListVillagesInput,
  UpdateVillageInput,
} from '../interfaces/village.interface';

export const createVillage = async (req: Request, res: Response) => {
  const village = await villageService.create(
    req.validated.body as CreateVillageInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, village, { statusCode: 201 });
};

export const listVillages = async (req: Request, res: Response) => {
  const result = await villageService.list(req.validated.query as unknown as ListVillagesInput);
  return sendSuccess(res, result.villages, { pagination: result.pagination });
};

export const getVillage = async (req: Request, res: Response) => {
  const village = await villageService.getById(req.validated.params.id!);
  return sendSuccess(res, village);
};

export const updateVillage = async (req: Request, res: Response) => {
  const village = await villageService.update(
    req.validated.params.id!,
    req.validated.body as UpdateVillageInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, village);
};

export const deleteVillage = async (req: Request, res: Response) => {
  await villageService.delete(req.validated.params.id!, getAuthenticatedActor(req));
  return res.status(204).send();
};
