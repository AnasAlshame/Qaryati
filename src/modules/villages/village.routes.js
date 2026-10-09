const { Router } = require('express');
const { validate } = require('../../middleware/validate');
const { asyncHandler } = require('../../shared/utils/async-handler');
const controller = require('./village.controller');
const nameController = require('./village-name.controller');
const {
  createVillageSchema,
  updateVillageSchema,
  villageIdSchema,
  listVillagesSchema,
  listVillageNamesSchema,
  createVillageNameSchema,
  updateVillageNameSchema,
  villageNameIdSchema,
} = require('./village.validation');

const villageRouter = Router();

villageRouter
  .route('/')
  .post(validate(createVillageSchema), asyncHandler(controller.createVillage))
  .get(validate(listVillagesSchema), asyncHandler(controller.listVillages));

villageRouter
  .route('/:id/names')
  .get(
    validate(listVillageNamesSchema),
    asyncHandler(nameController.listVillageNames),
  )
  .post(
    validate(createVillageNameSchema),
    asyncHandler(nameController.createVillageName),
  );

villageRouter
  .route('/:id/names/:nameId')
  .patch(
    validate(updateVillageNameSchema),
    asyncHandler(nameController.updateVillageName),
  )
  .delete(
    validate(villageNameIdSchema),
    asyncHandler(nameController.deleteVillageName),
  );

villageRouter
  .route('/:id')
  .get(validate(villageIdSchema), asyncHandler(controller.getVillage))
  .patch(validate(updateVillageSchema), asyncHandler(controller.updateVillage))
  .delete(validate(villageIdSchema), asyncHandler(controller.deleteVillage));

module.exports = { villageRouter };
