import { Router } from 'express';
import * as controller from '../controllers/economic-activity.controller';
import { requireAuthentication } from '../middleware/require-authentication';
import { requireRole } from '../middleware/require-role';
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
    requireAuthentication,
    requireRole('EDITOR', 'ADMIN'),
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
    requireAuthentication,
    requireRole('EDITOR', 'ADMIN'),
    validateRequest(updateEconomicActivitySchema),
    asyncHandler(controller.updateEconomicActivity),
  )
  .delete(
    requireAuthentication,
    requireRole('EDITOR', 'ADMIN'),
    validateRequest(economicActivityIdSchema),
    asyncHandler(controller.deleteEconomicActivity),
  );
