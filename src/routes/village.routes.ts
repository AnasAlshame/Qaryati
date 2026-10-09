import { Router } from 'express';
import * as villageController from '../controllers/village.controller';
import * as villageNameController from '../controllers/village-name.controller';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  createVillageNameSchema,
  createVillageSchema,
  listVillageNamesSchema,
  listVillagesSchema,
  updateVillageNameSchema,
  updateVillageSchema,
  villageIdSchema,
  villageNameIdSchema,
} from '../validators/village.validator';

export const villageRouter = Router();

villageRouter
  .route('/')
  .post(validateRequest(createVillageSchema), asyncHandler(villageController.createVillage))
  .get(validateRequest(listVillagesSchema), asyncHandler(villageController.listVillages));

villageRouter
  .route('/:id/names')
  .get(
    validateRequest(listVillageNamesSchema),
    asyncHandler(villageNameController.listVillageNames),
  )
  .post(
    validateRequest(createVillageNameSchema),
    asyncHandler(villageNameController.createVillageName),
  );

villageRouter
  .route('/:id/names/:nameId')
  .patch(
    validateRequest(updateVillageNameSchema),
    asyncHandler(villageNameController.updateVillageName),
  )
  .delete(
    validateRequest(villageNameIdSchema),
    asyncHandler(villageNameController.deleteVillageName),
  );

villageRouter
  .route('/:id')
  .get(validateRequest(villageIdSchema), asyncHandler(villageController.getVillage))
  .patch(validateRequest(updateVillageSchema), asyncHandler(villageController.updateVillage))
  .delete(validateRequest(villageIdSchema), asyncHandler(villageController.deleteVillage));
