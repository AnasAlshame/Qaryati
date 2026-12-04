import { Router } from 'express';
import * as geographyController from '../controllers/geography.controller';
import * as geographySuggestionController from '../controllers/geography-suggestion.controller';
import { requireEditor } from '../middleware/access-policy';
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
  // Saving coordinates is the verification step for a geocoding candidate.
  .put(
    requireEditor,
    validateRequest(upsertGeographySchema),
    asyncHandler(geographyController.upsertGeography),
  );

// Returns unverified candidates from the external provider. This is an editorial tool,
// and each call uses the rate-limited third-party quota (Nominatim allows 1 request/second),
// so only curators may call it.
geographyRouter
  .route('/:villageId/suggestions')
  .get(
    requireEditor,
    validateRequest(geographySuggestionsSchema),
    asyncHandler(geographySuggestionController.getGeographySuggestions),
  );
