import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import type {
  UpdateVillageNameInput,
  VillageNameInput,
} from '../interfaces/village.interface';
import { villageNameService } from '../services/village-name.service';
import { sendSuccess } from '../utils/api-response';

export const listVillageNames = async (req: Request, res: Response) => {
  const names = await villageNameService.list(req.validated.params.id!);
  return sendSuccess(res, names);
};

export const createVillageName = async (req: Request, res: Response) => {
  const name = await villageNameService.create(
    req.validated.params.id!,
    req.validated.body as VillageNameInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, name, { statusCode: 201 });
};

export const updateVillageName = async (req: Request, res: Response) => {
  const name = await villageNameService.update(
    req.validated.params.id!,
    req.validated.params.nameId!,
    req.validated.body as UpdateVillageNameInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, name);
};

export const deleteVillageName = async (req: Request, res: Response) => {
  await villageNameService.delete(
    req.validated.params.id!,
    req.validated.params.nameId!,
    getAuthenticatedActor(req),
  );
  return res.status(204).send();
};
