import type { Request, Response } from 'express';
import { sourceService } from '../services/source.service';
import { sendSuccess } from '../utils/api-response';

export const createSource = async (req: Request, res: Response) => {
  const source = await sourceService.create(req.validated.body);
  return sendSuccess(res, source, { statusCode: 201 });
};

export const listSources = async (_req: Request, res: Response) => {
  return sendSuccess(res, await sourceService.list());
};
