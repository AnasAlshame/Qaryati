import { Router } from 'express';
import * as landmarkController from '../controllers/landmark.controller';
import { requireActor } from '../middleware/require-actor';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import { createLandmarkSchema, listLandmarksSchema } from '../validators/landmark.validator';

export const landmarkRouter = Router();

landmarkRouter.post(
  '/',
  requireActor,
  validateRequest(createLandmarkSchema),
  asyncHandler(landmarkController.createLandmark),
);
landmarkRouter.get(
  '/:villageId',
  validateRequest(listLandmarksSchema),
  asyncHandler(landmarkController.listVillageLandmarks),
);
