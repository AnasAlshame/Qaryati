const express = require('express');
const { apiRouter } = require('./routes');
const { notFound } = require('./middleware/not-found');
const { errorHandler } = require('./middleware/error-handler');

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false }));

app.use('/api/v1', apiRouter);

app.use(notFound);
app.use(errorHandler);

module.exports = { app };

