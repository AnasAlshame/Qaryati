import type { Request, Response } from 'express';
import type { CreateHistoryEntryInput, GetHistoryInput } from '../interfaces/history.interface';
import { getAuthenticatedActor } from '../middleware/require-actor';
import { historyService } from '../services/history.service';
import { sendSuccess } from '../utils/api-response';

export const createHistoryEntry = async (req: Request, res: Response) => {
  const entry = await historyService.create(
    req.validated.body as CreateHistoryEntryInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, entry, { statusCode: 201 });
};

export const getVillageHistory = async (req: Request, res: Response) => {
  const result = await historyService.getByVillage(
    req.validated.params.villageId!,
    req.validated.query as unknown as GetHistoryInput,
  );
  return sendSuccess(res, result.history, { pagination: result.pagination });
};
