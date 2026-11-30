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
import { userRouter } from './user.routes';
import { auditRouter } from './audit.routes';
import { economyRouter } from './economy.routes';
import { facilityRouter } from './facility.routes';
import { sourceRouter } from './source.routes';
import { populationRouter } from './population.routes';
import { governorateRouter, localAuthorityRouter } from './local-authority.routes';
import { sendSuccess } from '../utils/api-response';
import { buildOpenApiDocument } from '../docs/openapi-document';

let openApiDocument: Record<string, unknown> | undefined;

export const apiRouter = Router();

apiRouter.get('/', (_req, res) =>
  sendSuccess(res, { name: 'Qaryati API', version: 'v1' }),
);

apiRouter.use('/health', healthRouter);

// Machine-readable contract, generated from the same validators the routes use.
apiRouter.get('/openapi.json', (_req, res) => {
  openApiDocument ??= buildOpenApiDocument();
  res.json(openApiDocument);
});

apiRouter.use('/auth', authRouter);

apiRouter.use('/users', userRouter);

apiRouter.use('/audit-logs', auditRouter);

apiRouter.use('/economy', economyRouter);

apiRouter.use('/facilities', facilityRouter);

apiRouter.use(
  '/villages/:villageId/agricultural-products',
  agriculturalProductRouter,
);

apiRouter.use('/governorates', governorateRouter);

apiRouter.use('/local-authorities', localAuthorityRouter);

apiRouter.use('/villages', villageRouter);

apiRouter.use('/geography', geographyRouter);

apiRouter.use('/nearby-places', nearbyPlaceRouter);

apiRouter.use('/sources', sourceRouter);

apiRouter.use('/population', populationRouter);

apiRouter.use('/history', historyRouter);

apiRouter.use('/heritage', heritageRouter);

apiRouter.use('/landmarks', landmarkRouter);
