import { Router } from 'express';
import * as geographyController from '../controllers/geography.controller';
import * as geographySuggestionController from '../controllers/geography-suggestion.controller';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  upsertGeographySchema,
  villageGeographyIdSchema,
} from '../validators/geography.validator';
import { geographySuggestionsSchema } from '../validators/geography-suggestion.validator';

export const geographyRouter = Router();

geographyRouter
  .route('/:villageId')
  .get(
    validateRequest(villageGeographyIdSchema),
    asyncHandler(geographyController.getGeography),
  )
  .put(
    validateRequest(upsertGeographySchema),
    asyncHandler(geographyController.upsertGeography),
  );

// Read-only: returns unverified candidates from the external provider.
geographyRouter
  .route('/:villageId/suggestions')
  .get(
    validateRequest(geographySuggestionsSchema),
    asyncHandler(geographySuggestionController.getGeographySuggestions),
  );