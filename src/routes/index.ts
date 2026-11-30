import { Router } from 'express';
import { healthRouter } from './health.routes';
import { heritageRouter } from './heritage.routes';
import { historyRouter } from './history.routes';
import { landmarkRouter } from './landmark.routes';
import { villageRouter } from './village.routes';
import { geographyRouter } from './geography.routes';
import { nearbyPlaceRouter } from './nearby-place.routes';
import { agriculturalProductRouter } from './agricultural-product.routes';
import { authRouter } from './auth.routes';
import { economyRouter } from './economy.routes';
import { facilityRouter } from './facility.routes';
import { sourceRouter } from './source.routes';
import { populationRouter } from './population.routes';
import { sendSuccess } from '../utils/api-response';

export const apiRouter = Router();

apiRouter.get('/', (_req, res) =>
  sendSuccess(res, { name: 'Qaryati API', version: 'v1' }),
);

apiRouter.use('/health', healthRouter);

apiRouter.use('/auth', authRouter);

apiRouter.use('/economy', economyRouter);

apiRouter.use('/facilities', facilityRouter);

apiRouter.use(
  '/villages/:villageId/agricultural-products',
  agriculturalProductRouter,
);

apiRouter.use('/villages', villageRouter);

apiRouter.use('/geography', geographyRouter);

apiRouter.use('/nearby-places', nearbyPlaceRouter);

apiRouter.use('/sources', sourceRouter);

apiRouter.use('/population', populationRouter);

apiRouter.use('/history', historyRouter);

apiRouter.use('/heritage', heritageRouter);

apiRouter.use('/landmarks', landmarkRouter);
