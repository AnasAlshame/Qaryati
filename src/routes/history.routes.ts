import { Router } from 'express';
import * as historyController from '../controllers/history.controller';
import { requireActor } from '../middleware/require-actor';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import { createHistoryEntrySchema, getHistorySchema } from '../validators/history.validator';

export const historyRouter = Router();

historyRouter.post(
  '/',
  requireActor,
  validateRequest(createHistoryEntrySchema),
  asyncHandler(historyController.createHistoryEntry),
);
historyRouter.get(
  '/:villageId',
  validateRequest(getHistorySchema),
  asyncHandler(historyController.getVillageHistory),
);
