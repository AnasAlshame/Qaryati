import { Router } from 'express';
import * as controller from '../controllers/economic-activity.controller';
import { requireEditor } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  listEconomicActivitiesSchema,
  economicActivityIdSchema,
  createEconomicActivitySchema,
  updateEconomicActivitySchema,
} from '../validators/economic-activity.validator';

export const economyRouter = Router();

economyRouter
  .route('/:villageId')
  .get(
    validateRequest(listEconomicActivitiesSchema),
    asyncHandler(controller.listEconomicActivities),
  )
  .post(
    requireEditor,
    validateRequest(createEconomicActivitySchema),
    asyncHandler(controller.createEconomicActivity),
  );

economyRouter
  .route('/:villageId/:activityId')
  .get(
    validateRequest(economicActivityIdSchema),
    asyncHandler(controller.getEconomicActivity),
  )
  .patch(
    requireEditor,
    validateRequest(updateEconomicActivitySchema),
    asyncHandler(controller.updateEconomicActivity),
  )
  .delete(
    requireEditor,
    validateRequest(economicActivityIdSchema),
    asyncHandler(controller.deleteEconomicActivity),
  );
