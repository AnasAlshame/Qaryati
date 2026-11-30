import { Router } from 'express';
import * as controller from '../controllers/agricultural-product.controller';
import { requireEditor } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  agriculturalProductIdSchema,
  createAgriculturalProductSchema,
  listAgriculturalProductsSchema,
  updateAgriculturalProductSchema,
} from '../validators/agricultural-product.validator';

export const agriculturalProductRouter = Router({
  mergeParams: true,
});

agriculturalProductRouter
  .route('/')
  .get(
    validateRequest(listAgriculturalProductsSchema),
    asyncHandler(controller.listAgriculturalProducts),
  )
  .post(
    requireEditor,
    validateRequest(createAgriculturalProductSchema),
    asyncHandler(controller.createAgriculturalProduct),
  );

agriculturalProductRouter
  .route('/:productId')
  .get(
    validateRequest(agriculturalProductIdSchema),
    asyncHandler(controller.getAgriculturalProduct),
  )
  .patch(
    requireEditor,
    validateRequest(updateAgriculturalProductSchema),
    asyncHandler(controller.updateAgriculturalProduct),
  )
  .delete(
    requireEditor,
    validateRequest(agriculturalProductIdSchema),
    asyncHandler(controller.deleteAgriculturalProduct),
  );
