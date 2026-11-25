import { Router } from 'express';
import * as controller from '../controllers/facility.controller';
import { requireAuthentication } from '../middleware/require-authentication';
import { requireRole } from '../middleware/require-role';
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
    requireAuthentication,
    requireRole('EDITOR', 'ADMIN'),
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
    requireAuthentication,
    requireRole('EDITOR', 'ADMIN'),
    validateRequest(updateFacilitySchema),
    asyncHandler(controller.updateFacility),
  )
  .delete(
    requireAuthentication,
    requireRole('EDITOR', 'ADMIN'),
    validateRequest(facilityIdSchema),
    asyncHandler(controller.deleteFacility),
  );
