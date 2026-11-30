const express = require('express');
const request = require('supertest');
const { errorHandler } = require('../src/middleware/error-handler');

const appThrowing = (error) => {
  const app = express();
  app.get('/boom', (_req, _res, next) => next(error));
  app.use(errorHandler);
  return app;
};

describe('errorHandler', () => {
  it('maps foreign-key violations (e.g. a concurrent delete) to 409 without leaking SQL', async () => {
    const error = Object.assign(new Error('insert or update on table "villages" violates foreign key constraint'), {
      name: 'SequelizeForeignKeyConstraintError',
      parent: { code: '23503' },
    });

    const response = await request(appThrowing(error)).get('/boom');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'REFERENCE_CONFLICT',
        message: 'The request references a resource that does not exist or is still in use',
      },
    });
  });

  it('hides the message of unexpected errors', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const response = await request(appThrowing(new Error('password=hunter2 at db.js:42'))).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body.error).toEqual({ code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred' });
  });
});
