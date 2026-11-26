import { Router } from 'express';
import * as heritageController from '../controllers/heritage.controller';
import { requireWriteAccess } from '../middleware/require-actor';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  createHeritageItemSchema,
  listHeritageItemsSchema,
} from '../validators/heritage.validator';

export const heritageRouter = Router();

heritageRouter.post(
  '/',
  requireWriteAccess,
  validateRequest(createHeritageItemSchema),
  asyncHandler(heritageController.createHeritageItem),
);
heritageRouter.get(
  '/:villageId',
  validateRequest(listHeritageItemsSchema),
  asyncHandler(heritageController.listVillageHeritage),
);
