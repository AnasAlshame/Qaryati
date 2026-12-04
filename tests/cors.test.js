const express = require('express');
const request = require('supertest');
const { createCorsMiddleware } = require('../src/middleware/cors');
const { errorHandler } = require('../src/middleware/error-handler');

const ALLOWED = 'https://qaryati.example.org';

const buildApp = (origins) => {
  const app = express();
  app.use(createCorsMiddleware(origins));
  app.get('/resource', (_req, res) => res.json({ success: true }));
  app.post('/resource', (_req, res) => res.status(201).json({ success: true }));
  app.use(errorHandler);
  return app;
};

describe('CORS policy', () => {
  it('denies all cross-origin access by default', async () => {
    const response = await request(buildApp([])).get('/resource').set('Origin', ALLOWED);

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
    expect(response.headers.vary).toMatch(/Origin/);
  });

  it('does not affect same-origin or non-browser requests without an Origin header', async () => {
    const response = await request(buildApp([ALLOWED])).get('/resource');

    expect(response.status).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('echoes an allowlisted origin and never allows credentials', async () => {
    const response = await request(buildApp([ALLOWED])).get('/resource').set('Origin', ALLOWED);

    expect(response.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('answers an allowlisted preflight with the permitted methods and headers', async () => {
    const response = await request(buildApp([ALLOWED]))
      .options('/resource')
      .set('Origin', ALLOWED)
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Authorization, Content-Type');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(response.headers['access-control-allow-headers']).toContain('Authorization');
    expect(response.headers['access-control-allow-methods']).toContain('DELETE');
  });

  it('refuses a preflight from an origin that is not allowlisted', async () => {
    const response = await request(buildApp([ALLOWED]))
      .options('/resource')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'DELETE');

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      error: { code: 'CORS_ORIGIN_DENIED', message: 'Origin not allowed' },
    });
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('matches origins exactly, so look-alike hosts are not allowed', async () => {
    const response = await request(buildApp([ALLOWED]))
      .get('/resource')
      .set('Origin', `${ALLOWED}.evil.example`);

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('CORS_ALLOWED_ORIGINS configuration', () => {
  const loadEnv = (value) => {
    const previous = process.env.CORS_ALLOWED_ORIGINS;
    process.env.CORS_ALLOWED_ORIGINS = value;
    try {
      let loaded;
      jest.isolateModules(() => {
        loaded = require('../src/config/env').env;
      });
      return loaded;
    } finally {
      if (previous === undefined) delete process.env.CORS_ALLOWED_ORIGINS;
      else process.env.CORS_ALLOWED_ORIGINS = previous;
    }
  };

  it('parses a comma-separated list of exact origins', () => {
    expect(loadEnv(' https://a.example.org, http://localhost:5173 ').cors.allowedOrigins).toEqual([
      'https://a.example.org',
      'http://localhost:5173',
    ]);
  });

  it.each(['*', 'https://a.example.org/', 'https://a.example.org/path', 'ftp://a.example.org', 'not-a-url'])(
    'rejects %s at startup',
    (value) => {
      expect(() => loadEnv(value)).toThrow(/CORS_ALLOWED_ORIGINS/);
    },
  );
});
