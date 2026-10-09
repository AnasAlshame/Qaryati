import { Router } from 'express';
import { healthRouter } from './health.routes';
import { villageRouter } from './village.routes';
import { sendSuccess } from '../utils/api-response';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) =>
  sendSuccess(res, { name: 'Qaryati API', version: 'v1' }),
);
apiRouter.use('/health', healthRouter);
apiRouter.use('/villages', villageRouter);
