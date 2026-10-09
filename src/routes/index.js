const { Router } = require('express');
const { healthRouter } = require('./health.routes');
const { sendSuccess } = require('../shared/responses/api-response');
const { villageRouter } = require('../modules/villages');

const apiRouter = Router();

apiRouter.get('/', (_req, res) => {
  return sendSuccess(res, {
    name: 'Qaryati API',
    version: 'v1',
  });
});

apiRouter.use('/health', healthRouter);
apiRouter.use('/villages', villageRouter);

module.exports = { apiRouter };
