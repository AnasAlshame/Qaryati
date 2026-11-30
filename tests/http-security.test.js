const request = require('supertest');
const { app } = require('../src/app');

describe('HTTP Security Hardening', () => {
  it('removes the Express fingerprint header', async () => {
    const response = await request(app)
      .get('/api/v1');

    expect(response.status).toBe(200);
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('includes common security headers', async () => {
    const response = await request(app)
      .get('/api/v1');

    expect(response.status).toBe(200);

    expect(response.headers['x-content-type-options'])
      .toBe('nosniff');

    expect(response.headers['x-frame-options'])
      .toBe('SAMEORIGIN');

    expect(response.headers['referrer-policy'])
      .toBe('no-referrer');

    expect(response.headers['content-security-policy'])
      .toBeDefined();
  });

  it('does not force HTTPS in test mode', async () => {
    const response = await request(app)
      .get('/api/v1');

    expect(response.status).toBe(200);

    expect(
      response.headers['strict-transport-security'],
    ).toBeUndefined();
  });

  it('returns 400 for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');

    expect(response.status).toBe(400);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
  });

  it('returns 413 for an oversized JSON body', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        padding: 'x'.repeat(1024 * 1024),
      });

    expect(response.status).toBe(413);

    expect(response.body).toEqual({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds the allowed size',
      },
    });
  });

  it('includes security headers on error responses', async () => {
    const response = await request(app)
      .get('/api/v1/endpoint-that-does-not-exist');

    expect(response.status).toBe(404);

    expect(response.headers['x-content-type-options'])
      .toBe('nosniff');

    expect(response.headers['x-powered-by'])
      .toBeUndefined();
  });

  it('preserves successful API responses', async () => {
    const response = await request(app)
      .get('/api/v1');

    expect(response.status).toBe(200);

    expect(response.body).toEqual({
      success: true,
      data: {
        name: 'Qaryati API',
        version: 'v1',
      },
    });
  });
});
