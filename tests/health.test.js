jest.mock('../src/config/database', () => ({
  sequelize: {
    authenticate: jest.fn().mockResolvedValue(undefined),
  },
}));

const request = require('supertest');
const { app } = require('../src/app');
const { sequelize } = require('../src/config/database');

describe('GET /api/v1', () => {
  it('returns API metadata', async () => {
    const response = await request(app).get('/api/v1');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: { name: 'Qaryati API', version: 'v1' },
    });
  });
});

describe('GET /api/v1/health', () => {
  it('returns a healthy response when the database is reachable', async () => {
    const response = await request(app).get('/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.database).toBe('connected');
    expect(sequelize.authenticate).toHaveBeenCalledTimes(1);
  });
});

describe('unknown routes', () => {
  it('returns the standard 404 response', async () => {
    const response = await request(app).get('/api/v1/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'ROUTE_NOT_FOUND' },
    });
  });
});
