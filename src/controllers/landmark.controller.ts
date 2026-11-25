import type { Request, Response } from 'express';
import type { CreateLandmarkInput, ListLandmarksInput } from '../interfaces/landmark.interface';
import { landmarkService } from '../services/landmark.service';
import { sendSuccess } from '../utils/api-response';

export const createLandmark = async (req: Request, res: Response) => {
  const landmark = await landmarkService.create(req.validated.body as CreateLandmarkInput);
  return sendSuccess(res, landmark, { statusCode: 201 });
};

export const listVillageLandmarks = async (req: Request, res: Response) => {
  const result = await landmarkService.listByVillage(
    req.validated.params.villageId!,
    req.validated.query as unknown as ListLandmarksInput,
  );
  return sendSuccess(res, result.landmarks, { pagination: result.pagination });
};
