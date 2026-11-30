import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import { populationService } from '../services/population.service';
import { sendSuccess } from '../utils/api-response';
import type { PopulationInput } from '../validators/population.validator';

export const createPopulation = async (req: Request, res: Response) => {
  const record = await populationService.create(
    req.validated.body as PopulationInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, record, { statusCode: 201 });
};

export const listPopulation = async (req: Request, res: Response) => {
  const records = await populationService.list(req.validated.params.villageId!);
  return sendSuccess(res, records);
};

export const updatePopulation = async (req: Request, res: Response) => {
  const record = await populationService.update(
    req.validated.params.id!,
    req.validated.body as PopulationInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, record);
};

export const deletePopulation = async (req: Request, res: Response) => {
  await populationService.delete(req.validated.params.id!, getAuthenticatedActor(req));
  return res.status(204).send();
};
