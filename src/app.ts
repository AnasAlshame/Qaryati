import express from 'express';
import helmet from 'helmet';
import { errorHandler } from './middleware/error-handler';
import { notFound } from './middleware/not-found';
import { requestBodyErrorHandler } from './middleware/request-body-error';
import { apiRouter } from './routes';
import { requestLogger } from './utils/logger';

export const app = express();

app.disable('x-powered-by');

// HSTS is enabled in production but disabled locally to avoid
// forcing HTTPS on the development server.
app.use(
  helmet({
    strictTransportSecurity:
      process.env.NODE_ENV === 'production'
        ? undefined
        : false,
  }),
);

app.use(requestLogger);

// Restrict incoming request bodies to prevent excessive memory use.
app.use(express.json({ limit: '1mb' }));
app.use(
  express.urlencoded({
    extended: false,
    limit: '1mb',
  }),
);

// Normalize body-parser failures before requests reach the API.
app.use(requestBodyErrorHandler);

app.use('/api/v1', apiRouter);

app.use(notFound);
app.use(errorHandler);
