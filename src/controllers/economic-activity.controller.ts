import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import {
  economicActivityService,
  type CreateEconomicActivityInput,
  type UpdateEconomicActivityInput,
  type ListEconomicActivitiesInput,
} from '../services/economic-activity.service';
import { sendSuccess } from '../utils/api-response';

export const listEconomicActivities = async (
  req: Request,
  res: Response,
) => {
  const result = await economicActivityService.list(
    req.validated.params.villageId!,
    req.validated.query as unknown as ListEconomicActivitiesInput,
  );

  return sendSuccess(res, result.economicActivities, {
    pagination: result.pagination,
  });
};

export const getEconomicActivity = async (
  req: Request,
  res: Response,
) => {
  const activity = await economicActivityService.getById(
    req.validated.params.villageId!,
    req.validated.params.activityId!,
  );

  return sendSuccess(res, activity);
};

export const createEconomicActivity = async (
  req: Request,
  res: Response,
) => {
  const activity = await economicActivityService.create(
    req.validated.params.villageId!,
    req.validated.body as CreateEconomicActivityInput,
    getAuthenticatedActor(req),
  );

  return sendSuccess(res, activity, {
    statusCode: 201,
  });
};

export const updateEconomicActivity = async (
  req: Request,
  res: Response,
) => {
  const activity = await economicActivityService.update(
    req.validated.params.villageId!,
    req.validated.params.activityId!,
    req.validated.body as UpdateEconomicActivityInput,
    getAuthenticatedActor(req),
  );

  return sendSuccess(res, activity);
};

export const deleteEconomicActivity = async (
  req: Request,
  res: Response,
) => {
  await economicActivityService.delete(
    req.validated.params.villageId!,
    req.validated.params.activityId!,
    getAuthenticatedActor(req),
  );

  return res.status(204).send();
};
