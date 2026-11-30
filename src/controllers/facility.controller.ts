import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import {
  facilityService,
  type CreateFacilityInput,
  type UpdateFacilityInput,
  type ListFacilitiesInput,
} from '../services/facility.service';
import { sendSuccess } from '../utils/api-response';

export const listFacilities = async (
  req: Request,
  res: Response,
) => {
  const result = await facilityService.list(
    req.validated.query as unknown as ListFacilitiesInput,
  );

  return sendSuccess(res, result.facilities, {
    pagination: result.pagination,
  });
};

export const getFacility = async (
  req: Request,
  res: Response,
) => {
  const facility = await facilityService.getById(
    req.validated.params.facilityId!,
  );

  return sendSuccess(res, facility);
};

export const createFacility = async (
  req: Request,
  res: Response,
) => {
  const facility = await facilityService.create(
    req.validated.body as CreateFacilityInput,
    getAuthenticatedActor(req),
  );

  return sendSuccess(res, facility, {
    statusCode: 201,
  });
};

export const updateFacility = async (
  req: Request,
  res: Response,
) => {
  const facility = await facilityService.update(
    req.validated.params.facilityId!,
    req.validated.body as UpdateFacilityInput,
    getAuthenticatedActor(req),
  );

  return sendSuccess(res, facility);
};

export const deleteFacility = async (
  req: Request,
  res: Response,
) => {
  await facilityService.delete(
    req.validated.params.facilityId!,
    getAuthenticatedActor(req),
  );

  return res.status(204).send();
};
