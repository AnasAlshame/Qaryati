const { sequelize } = require('../config/database');
const { asyncHandler } = require('../shared/utils/async-handler');
const { sendSuccess } = require('../shared/responses/api-response');

const getHealth = asyncHandler(async (_req, res) => {
  await sequelize.authenticate();

  return sendSuccess(res, {
    status: 'ok',
    database: 'connected',
    timestamp: new Date().toISOString(),
  });
});

module.exports = { getHealth };
