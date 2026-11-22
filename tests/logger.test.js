jest.mock('../src/config/database', () => ({
  sequelize: {
    authenticate: jest.fn().mockResolvedValue(undefined),
  },
}));

const request = require('supertest');
const { app } = require('../src/app');
const { sanitizeLogData } = require('../src/utils/logger');

describe('Logger & Request Tracing Infrastructure', () => {
  it('assigns and returns x-request-id header for incoming requests', async () => {
    const res = await request(app).get('/api/v1');
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeDefined();
    expect(typeof res.headers['x-request-id']).toBe('string');
    expect(res.headers['x-request-id'].length).toBeGreaterThan(0);
  });

  it('preserves client-provided x-request-id if supplied', async () => {
    const customId = 'custom-trace-uuid-12345';
    const res = await request(app)
      .get('/api/v1')
      .set('x-request-id', customId);
    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBe(customId);
  });

  it('sanitizes sensitive fields such as password, token, authorization', () => {
    const sensitivePayload = {
      user: 'admin',
      password: 'SuperSecretPassword',
      nested: {
        token: 'jwt.token.here',
        authorization: 'Bearer secret_token',
        normalField: 'visibleValue',
      },
      apiKey: 'api-key-value',
    };

    const sanitized = sanitizeLogData(sensitivePayload);
    expect(sanitized.password).toBe('[REDACTED]');
    expect(sanitized.apiKey).toBe('[REDACTED]');
    expect(sanitized.nested.token).toBe('[REDACTED]');
    expect(sanitized.nested.authorization).toBe('[REDACTED]');
    expect(sanitized.nested.normalField).toBe('visibleValue');
    expect(sanitized.user).toBe('admin');
  });
});
