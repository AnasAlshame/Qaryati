import { Router } from 'express';
import * as geographyController from '../controllers/geography.controller';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  upsertGeographySchema,
  villageGeographyIdSchema,
} from '../validators/geography.validator';

export const geographyRouter = Router();

// 1. المسار الأكثر تحديداً أولاً
geographyRouter
  .route('/:villageId/geocode')
  .post(
    validateRequest(villageGeographyIdSchema),
    asyncHandler(geographyController.geocodeGeography),
  );

// 2. المسار العام بعده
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