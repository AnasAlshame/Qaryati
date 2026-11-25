import { Router } from 'express';
import { healthRouter } from './health.routes';
import { heritageRouter } from './heritage.routes';
import { historyRouter } from './history.routes';
import { landmarkRouter } from './landmark.routes';
import { villageRouter } from './village.routes';
import { sendSuccess } from '../utils/api-response';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) =>
  sendSuccess(res, { name: 'Qaryati API', version: 'v1' }),
);
apiRouter.use('/health', healthRouter);
apiRouter.use('/villages', villageRouter);
apiRouter.use('/history', historyRouter);
apiRouter.use('/heritage', heritageRouter);
apiRouter.use('/landmarks', landmarkRouter);
