import { Router } from 'express';
import * as controller from '../controllers/agricultural-product.controller';
import { requireAuthentication } from '../middleware/require-authentication';
import { requireRole } from '../middleware/require-role';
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
    requireAuthentication,
    requireRole('ADMIN', 'EDITOR'),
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
    requireAuthentication,
    requireRole('ADMIN', 'EDITOR'),
    validateRequest(updateAgriculturalProductSchema),
    asyncHandler(controller.updateAgriculturalProduct),
  )
  .delete(
    requireAuthentication,
    requireRole('ADMIN', 'EDITOR'),
    validateRequest(agriculturalProductIdSchema),
    asyncHandler(controller.deleteAgriculturalProduct),
  );
