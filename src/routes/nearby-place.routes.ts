import { Router } from 'express';
import * as nearbyPlaceController from '../controllers/nearby-place.controller';
import { requireEditor } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  nearbyPlaceParamsSchema,
  nearbyPlacesParamsSchema,
  createNearbyPlaceSchema,
  updateNearbyPlaceSchema,
} from '../validators/nearby-place.validator';

export const nearbyPlaceRouter = Router();

nearbyPlaceRouter
  .route('/:villageId')
  .get(
    validateRequest(nearbyPlacesParamsSchema),
    asyncHandler(nearbyPlaceController.getNearbyPlaces),
  )
  .post(
    requireEditor,
    validateRequest(createNearbyPlaceSchema),
    asyncHandler(nearbyPlaceController.createNearbyPlace),
  );

// PATCH (not PUT): the body is a partial update, same convention as /villages/:id.
nearbyPlaceRouter
  .route('/:villageId/:placeId')
  .patch(
    requireEditor,
    validateRequest(updateNearbyPlaceSchema),
    asyncHandler(nearbyPlaceController.updateNearbyPlace),
  )
  .delete(
    requireEditor,
    validateRequest(nearbyPlaceParamsSchema),
    asyncHandler(nearbyPlaceController.deleteNearbyPlace),
  );
