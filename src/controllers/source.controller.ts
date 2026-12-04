import type { Request, Response } from 'express';
import { getAuthenticatedActor } from '../middleware/require-actor';
import { sourceService } from '../services/source.service';
import { sendSuccess } from '../utils/api-response';
import type { ListSourcesInput, SourceInput } from '../validators/source.validator';

export const createSource = async (req: Request, res: Response) => {
  const source = await sourceService.create(
    req.validated.body as SourceInput,
    getAuthenticatedActor(req),
  );
  return sendSuccess(res, source, { statusCode: 201 });
};

export const listSources = async (req: Request, res: Response) => {
  const result = await sourceService.list(req.validated.query as unknown as ListSourcesInput);
  return sendSuccess(res, result.sources, { pagination: result.pagination });
};
