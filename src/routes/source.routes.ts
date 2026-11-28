import { Router } from 'express';
import { createSource, listSources } from '../controllers/source.controller';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import { createSourceSchema, listSourcesSchema } from '../validators/source.validator';

export const sourceRouter = Router();

sourceRouter.route('/')
  .post(validateRequest(createSourceSchema), asyncHandler(createSource))
  .get(validateRequest(listSourcesSchema), asyncHandler(listSources));
