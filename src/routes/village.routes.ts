import { Router } from 'express';
import * as villageController from '../controllers/village.controller';
import * as villageNameController from '../controllers/village-name.controller';
import { requireAdmin, requireEditor } from '../middleware/access-policy';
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
  .post(
    requireEditor,
    validateRequest(createVillageSchema),
    asyncHandler(villageController.createVillage),
  )
  .get(validateRequest(listVillagesSchema), asyncHandler(villageController.listVillages));

villageRouter
  .route('/:id/names')
  .get(
    validateRequest(listVillageNamesSchema),
    asyncHandler(villageNameController.listVillageNames),
  )
  .post(
    requireEditor,
    validateRequest(createVillageNameSchema),
    asyncHandler(villageNameController.createVillageName),
  );

villageRouter
  .route('/:id/names/:nameId')
  .patch(
    requireEditor,
    validateRequest(updateVillageNameSchema),
    asyncHandler(villageNameController.updateVillageName),
  )
  .delete(
    requireEditor,
    validateRequest(villageNameIdSchema),
    asyncHandler(villageNameController.deleteVillageName),
  );

villageRouter
  .route('/:id')
  .get(validateRequest(villageIdSchema), asyncHandler(villageController.getVillage))
  .patch(
    requireEditor,
    validateRequest(updateVillageSchema),
    asyncHandler(villageController.updateVillage),
  )
  // Deleting a village cascades to every module's records for it, so only ADMIN may do it.
  .delete(
    requireAdmin,
    validateRequest(villageIdSchema),
    asyncHandler(villageController.deleteVillage),
  );
