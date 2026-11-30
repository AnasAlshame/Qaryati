import { Router } from 'express';
import { createSource, listSources } from '../controllers/source.controller';
import { requireEditor } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import { createSourceSchema, listSourcesSchema } from '../validators/source.validator';

export const sourceRouter = Router();

sourceRouter.route('/')
  .post(requireEditor, validateRequest(createSourceSchema), asyncHandler(createSource))
  .get(validateRequest(listSourcesSchema), asyncHandler(listSources));
