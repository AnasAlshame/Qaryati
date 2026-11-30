import { Router } from 'express';
import * as controller from '../controllers/population.controller';
import { requireEditor } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  createPopulationSchema,
  deletePopulationSchema,
  listPopulationSchema,
  updatePopulationSchema,
} from '../validators/population.validator';

export const populationRouter = Router();

populationRouter.post(
  '/',
  requireEditor,
  validateRequest(createPopulationSchema),
  asyncHandler(controller.createPopulation),
);
populationRouter.get('/:villageId', validateRequest(listPopulationSchema), asyncHandler(controller.listPopulation));
populationRouter.route('/:id')
  .put(requireEditor, validateRequest(updatePopulationSchema), asyncHandler(controller.updatePopulation))
  .delete(requireEditor, validateRequest(deletePopulationSchema), asyncHandler(controller.deletePopulation));
