import { Router } from 'express';
import * as controller from '../controllers/facility.controller';
import { requireEditor } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  listFacilitiesSchema,
  facilityIdSchema,
  createFacilitySchema,
  updateFacilitySchema,
} from '../validators/facility.validator';

export const facilityRouter = Router();

facilityRouter
  .route('/')
  .get(
    validateRequest(listFacilitiesSchema),
    asyncHandler(controller.listFacilities),
  )
  .post(
    requireEditor,
    validateRequest(createFacilitySchema),
    asyncHandler(controller.createFacility),
  );

facilityRouter
  .route('/:facilityId')
  .get(
    validateRequest(facilityIdSchema),
    asyncHandler(controller.getFacility),
  )
  .patch(
    requireEditor,
    validateRequest(updateFacilitySchema),
    asyncHandler(controller.updateFacility),
  )
  .delete(
    requireEditor,
    validateRequest(facilityIdSchema),
    asyncHandler(controller.deleteFacility),
  );
