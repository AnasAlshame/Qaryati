const { villageNameService } = require('./village-name.service');
const { sendSuccess } = require('../../shared/responses/api-response');

const listVillageNames = async (req, res) => {
  const names = await villageNameService.list(req.validated.params.id);
  return sendSuccess(res, names);
};

const createVillageName = async (req, res) => {
  const name = await villageNameService.create(
    req.validated.params.id,
    req.validated.body,
  );
  return sendSuccess(res, name, { statusCode: 201 });
};

const updateVillageName = async (req, res) => {
  const name = await villageNameService.update(
    req.validated.params.id,
    req.validated.params.nameId,
    req.validated.body,
  );
  return sendSuccess(res, name);
};

const deleteVillageName = async (req, res) => {
  await villageNameService.delete(
    req.validated.params.id,
    req.validated.params.nameId,
  );
  return res.status(204).send();
};

module.exports = {
  listVillageNames,
  createVillageName,
  updateVillageName,
  deleteVillageName,
};

