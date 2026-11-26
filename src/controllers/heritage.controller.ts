import type { Request, Response } from 'express';
import type {
  CreateHeritageItemInput,
  ListHeritageItemsInput,
} from '../interfaces/heritage.interface';
import { getAuthenticatedActor } from '../middleware/require-actor';
import { heritageService } from '../services/heritage.service';
import { sendSuccess } from '../utils/api-response';

export const createHeritageItem = async (req: Request, res: Response) => {
  const item = await heritageService.create(
    req.validated.body as CreateHeritageItemInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, item, { statusCode: 201 });
};

export const listVillageHeritage = async (req: Request, res: Response) => {
  const result = await heritageService.listByVillage(
    req.validated.params.villageId!,
    req.validated.query as unknown as ListHeritageItemsInput,
  );
  return sendSuccess(res, result.items, { pagination: result.pagination });
};
