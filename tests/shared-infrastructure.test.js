const { z } = require('zod');
const request = require('supertest');

jest.mock('../src/config/database', () => ({
  sequelize: {
    authenticate: jest.fn().mockResolvedValue(undefined),
  },
}));

const express = require('express');
const { validate } = require('../src/middleware/validate');
const { errorHandler } = require('../src/middleware/error-handler');
const { asyncHandler } = require('../src/shared/utils/async-handler');
const { sendSuccess } = require('../src/shared/responses/api-response');
const { NotFoundError } = require('../src/shared/errors/app-error');

describe('shared API infrastructure', () => {
  it('returns the standard success shape with optional metadata', async () => {
    const app = express();
    app.get('/items', (_req, res) =>
      sendSuccess(res, [{ id: 1 }], { meta: { total: 1 } }),
    );

    const response = await request(app).get('/items');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: [{ id: 1 }],
      meta: { total: 1 },
    });
  });

  it('returns structured validation errors', async () => {
    const app = express();
    app.use(express.json());
    app.post(
      '/items',
      validate(
        z.object({
          body: z.object({ name: z.string().min(1) }),
          params: z.object({}),
          query: z.object({}),
        }),
      ),
      (_req, res) => sendSuccess(res, {}, { statusCode: 201 }),
    );
    app.use(errorHandler);

    const response = await request(app).post('/items').send({ name: '' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
      },
    });
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'body.name' }),
      ]),
    );
  });

  it('serializes service errors through the global error handler', async () => {
    const app = express();
    app.get(
      '/missing',
      asyncHandler(async () => {
        throw new NotFoundError('Village not found', 'VILLAGE_NOT_FOUND');
      }),
    );
    app.use(errorHandler);

    const response = await request(app).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'VILLAGE_NOT_FOUND',
        message: 'Village not found',
      },
    });
  });

  it('returns a retryable conflict for PostgreSQL serialization failures', async () => {
    const app = express();
    app.get(
      '/conflict',
      asyncHandler(async () => {
        const error = new Error('could not serialize access');
        error.parent = { code: '40001' };
        throw error;
      }),
    );
    app.use(errorHandler);

    const response = await request(app).get('/conflict');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'TRANSACTION_CONFLICT',
        message: 'The request conflicted with another transaction; please retry',
      },
    });
  });
});
