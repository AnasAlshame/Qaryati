import { Router } from 'express';
import * as landmarkController from '../controllers/landmark.controller';
import { requireEditor } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import { createLandmarkSchema, listLandmarksSchema } from '../validators/landmark.validator';

export const landmarkRouter = Router();

landmarkRouter.post(
  '/',
  requireEditor,
  validateRequest(createLandmarkSchema),
  asyncHandler(landmarkController.createLandmark),
);
landmarkRouter.get(
  '/:villageId',
  validateRequest(listLandmarksSchema),
  asyncHandler(landmarkController.listVillageLandmarks),
);
