import express from 'express';
import { errorHandler } from './middleware/error-handler';
import { notFound } from './middleware/not-found';
import { apiRouter } from './routes';
import { requestLogger } from './utils/logger';

export const app = express();

app.disable('x-powered-by');
app.use(requestLogger);
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));
app.use('/api/v1', apiRouter);
app.use(notFound);
app.use(errorHandler);
