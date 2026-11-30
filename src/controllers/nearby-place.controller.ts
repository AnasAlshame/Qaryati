import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import type { CreateNearbyPlaceInput } from '../interfaces/nearby-place.interface';
import { nearbyPlaceService } from '../services/nearby-place.service';
import { sendSuccess } from '../utils/api-response';

export const getNearbyPlaces = async (req: Request, res: Response) => {
  const places = await nearbyPlaceService.getByVillageId(
    req.validated.params.villageId!,
  );

  return sendSuccess(res, places);
};

export const createNearbyPlace = async (req: Request, res: Response) => {
  const place = await nearbyPlaceService.create(
    req.validated.params.villageId!,
    req.validated.body as CreateNearbyPlaceInput,
    getAuthenticatedActor(req),
  );

  return sendSuccess(res, place, { statusCode: 201 });
};

export const updateNearbyPlace = async (req: Request, res: Response) => {
  const place = await nearbyPlaceService.update(
    req.validated.params.villageId!,
    req.validated.params.placeId!,
    req.validated.body as Partial<CreateNearbyPlaceInput>,
    getAuthenticatedActor(req),
  );

  return sendSuccess(res, place);
};

export const deleteNearbyPlace = async (req: Request, res: Response) => {
  await nearbyPlaceService.delete(
    req.validated.params.villageId!,
    req.validated.params.placeId!,
    getAuthenticatedActor(req),
  );

  return res.status(204).send();
};