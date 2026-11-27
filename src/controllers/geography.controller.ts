import type { Request, Response } from 'express';
import type { UpsertGeographyInput } from '../interfaces/geography.interface';
import { geographyService } from '../services/geography.service';
import { sendSuccess } from '../utils/api-response';

export const getGeography = async (req: Request, res: Response) => {
  const geography = await geographyService.getByVillageId(
    req.validated.params.villageId!,
  );
  return sendSuccess(res, geography);
};

export const upsertGeography = async (req: Request, res: Response) => {
  const result = await geographyService.upsert(
    req.validated.params.villageId!,
    req.validated.body as UpsertGeographyInput,
  );
  // 201 when the record was created, 200 when an existing one was replaced.
  return sendSuccess(res, result.geography, {
    statusCode: result.created ? 201 : 200,
  });
  
};
export const geocodeGeography = async (req: Request, res: Response) => {
  const result = await geographyService.geocodeAndSave(
    req.validated.params.villageId!,
  );
  return sendSuccess(res, result.geography, {
    statusCode: result.created ? 201 : 200,
  });
};