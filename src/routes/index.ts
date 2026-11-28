import { Router } from 'express';
import { healthRouter } from './health.routes';
import { villageRouter } from './village.routes';
import { sourceRouter } from './source.routes';
import { populationRouter } from './population.routes';
import { sendSuccess } from '../utils/api-response';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) =>
  sendSuccess(res, { name: 'Qaryati API', version: 'v1' }),
);
apiRouter.use('/health', healthRouter);
apiRouter.use('/villages', villageRouter);
apiRouter.use('/sources', sourceRouter);
apiRouter.use('/population', populationRouter);
