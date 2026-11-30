import { Router } from 'express';
import * as controller from '../controllers/population.controller';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  createPopulationSchema,
  deletePopulationSchema,
  listPopulationSchema,
  updatePopulationSchema,
} from '../validators/population.validator';

export const populationRouter = Router();

populationRouter.post('/', validateRequest(createPopulationSchema), asyncHandler(controller.createPopulation));
populationRouter.get('/:villageId', validateRequest(listPopulationSchema), asyncHandler(controller.listPopulation));
populationRouter.route('/:id')
  .put(validateRequest(updatePopulationSchema), asyncHandler(controller.updatePopulation))
  .delete(validateRequest(deletePopulationSchema), asyncHandler(controller.deletePopulation));
