const { villageService } = require('./village.service');
const { sendSuccess } = require('../../shared/responses/api-response');

const createVillage = async (req, res) => {
  const village = await villageService.create(req.validated.body);
  return sendSuccess(res, village, { statusCode: 201 });
};

const listVillages = async (req, res) => {
  const result = await villageService.list(req.validated.query);
  return sendSuccess(res, result.villages, {
    pagination: result.pagination,
  });
};

const getVillage = async (req, res) => {
  const village = await villageService.getById(req.validated.params.id);
  return sendSuccess(res, village);
};

const updateVillage = async (req, res) => {
  const village = await villageService.update(
    req.validated.params.id,
    req.validated.body,
  );
  return sendSuccess(res, village);
};

const deleteVillage = async (req, res) => {
  await villageService.delete(req.validated.params.id);
  return res.status(204).send();
};

module.exports = {
  createVillage,
  listVillages,
  getVillage,
  updateVillage,
  deleteVillage,
};
