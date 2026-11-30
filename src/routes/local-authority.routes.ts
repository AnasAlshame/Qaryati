import { Router } from 'express';
import * as controller from '../controllers/local-authority.controller';
import { requireEditor } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import {
  createLocalAuthoritySchema,
  listGovernoratesSchema,
  listLocalAuthoritiesSchema,
  localAuthorityIdSchema,
  updateLocalAuthoritySchema,
} from '../validators/local-authority.validator';

export const governorateRouter = Router();

governorateRouter.get(
  '/',
  validateRequest(listGovernoratesSchema),
  asyncHandler(controller.listGovernorates),
);

export const localAuthorityRouter = Router();

localAuthorityRouter
  .route('/')
  .get(validateRequest(listLocalAuthoritiesSchema), asyncHandler(controller.listLocalAuthorities))
  .post(
    requireEditor,
    validateRequest(createLocalAuthoritySchema),
    asyncHandler(controller.createLocalAuthority),
  );

localAuthorityRouter
  .route('/:id')
  .get(validateRequest(localAuthorityIdSchema), asyncHandler(controller.getLocalAuthority))
  .patch(
    requireEditor,
    validateRequest(updateLocalAuthoritySchema),
    asyncHandler(controller.updateLocalAuthority),
  )
  .delete(
    requireEditor,
    validateRequest(localAuthorityIdSchema),
    asyncHandler(controller.deleteLocalAuthority),
  );
