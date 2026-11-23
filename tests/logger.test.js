jest.mock('../src/config/database', () => ({
  sequelize: {
    authenticate: jest.fn().mockResolvedValue(undefined),
  },
}));

const request = require('supertest');
const { app } = require('../src/app');
const {
  logger,
  sanitizeLogData,
  sanitizeUrl,
  sanitizeString,
  sanitizeUserAgent,
  normalizeRequestId,
} = require('../src/utils/logger');

describe('Logger & Security Redaction Infrastructure', () => {
  let logSpy;
  let warnSpy;
  let errorSpy;

  beforeEach(() => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  describe('URL Sanitization (Query Parameters Redaction)', () => {
    it('redacts sensitive parameters in query strings while keeping safe ones', () => {
      const url = '/api/v1/villages?search=Sebastia&token=SUPER_SECRET_123&page=1';
      const sanitized = sanitizeUrl(url);
      expect(sanitized).toContain('search=Sebastia');
      expect(sanitized).toContain('page=1');
      expect(sanitized).toContain('token=[REDACTED]');
      expect(sanitized).not.toContain('SUPER_SECRET_123');
    });

    it('redacts variations of sensitive keys: password, apiKey, access_token, client_secret, jwt', () => {
      const url = '/api/v1/test?password=p1&api_key=k1&access_token=a1&client-secret=s1&jwt=j1';
      const sanitized = sanitizeUrl(url);
      expect(sanitized).not.toContain('p1');
      expect(sanitized).not.toContain('k1');
      expect(sanitized).not.toContain('a1');
      expect(sanitized).not.toContain('s1');
      expect(sanitized).not.toContain('j1');
      expect(sanitized).toContain('[REDACTED]');
    });

    it('handles URLs without query strings safely', () => {
      expect(sanitizeUrl('/api/v1/villages')).toBe('/api/v1/villages');
    });
  });

  describe('Deep Object & Payload Redaction', () => {
    it('sanitizes sensitive fields inside objects and nested objects', () => {
      const payload = {
        name: 'test',
        password: 'RawPassword!',
        nested: {
          token: 'secret-token',
          authorization: 'Bearer 12345',
          safeKey: 'safeValue',
        },
        apiKey: 'key-1234',
      };
      const sanitized = sanitizeLogData(payload);
      expect(sanitized.password).toBe('[REDACTED]');
      expect(sanitized.apiKey).toBe('[REDACTED]');
      expect(sanitized.nested.token).toBe('[REDACTED]');
      expect(sanitized.nested.authorization).toBe('[REDACTED]');
      expect(sanitized.nested.safeKey).toBe('safeValue');
      expect(sanitized.name).toBe('test');
    });

    it('sanitizes arrays containing sensitive objects', () => {
      const arr = [
        { user: 'u1', password: 'p1' },
        { user: 'u2', refreshToken: 'r2' },
      ];
      const sanitized = sanitizeLogData(arr);
      expect(sanitized[0].password).toBe('[REDACTED]');
      expect(sanitized[1].refreshToken).toBe('[REDACTED]');
      expect(sanitized[0].user).toBe('u1');
    });

    it('handles circular references without throwing error', () => {
      const circularObj = { a: 1 };
      circularObj.self = circularObj;
      const sanitized = sanitizeLogData(circularObj);
      expect(sanitized.a).toBe(1);
      expect(sanitized.self).toBe('[CIRCULAR]');
    });
  });

  describe('String, Error Message, Stack Trace, and User-Agent Redaction', () => {
    it('redacts embedded credentials in raw strings (Bearer tokens, database URLs)', () => {
      const rawString = 'Failed to connect to postgresql://postgres:MySecretPass123@localhost:5432/db with token=xyz789';
      const sanitized = sanitizeString(rawString);
      expect(sanitized).not.toContain('MySecretPass123');
      expect(sanitized).not.toContain('xyz789');
      expect(sanitized).toContain('[REDACTED]');
    });

    it('redacts Bearer tokens in error messages and stack traces', () => {
      process.env.ENABLE_TEST_LOGS = 'true';
      try {
        const err = new Error('Auth failed with Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token123');
        err.stack = 'Error at Connection.query (password=SuperDBPass999)\n at async login';
        logger.error('Database connection failed', err, { contextSecret: 'secret_val' });

        const errorCalls = errorSpy.mock.calls.map((c) => c[0]).join('\n');
        expect(errorCalls).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.token123');
        expect(errorCalls).not.toContain('SuperDBPass999');
        expect(errorCalls).not.toContain('secret_val');
        expect(errorCalls).toContain('[REDACTED]');
      } finally {
        delete process.env.ENABLE_TEST_LOGS;
      }
    });

    it('bounds and sanitizes raw User-Agent values to prevent credential injection', () => {
      const sensitiveAgent = 'Mozilla/5.0 token=LEAKED_TOKEN_SECRET_12345';
      const sanitizedAgent = sanitizeUserAgent(sensitiveAgent);
      expect(sanitizedAgent).not.toContain('LEAKED_TOKEN_SECRET_12345');
      expect(sanitizedAgent).toContain('[REDACTED]');

      const oversizedAgent = 'A'.repeat(300);
      expect(sanitizeUserAgent(oversizedAgent).length).toBe(128);
      expect(sanitizeUserAgent(undefined)).toBeUndefined();
      expect(sanitizeUserAgent('   ')).toBeUndefined();
    });
  });

  describe('Request ID Validation & Normalization', () => {
    it('accepts valid custom request IDs within safe length and characters', () => {
      const safeId = 'req-trace_123.456:abc';
      expect(normalizeRequestId(safeId)).toBe(safeId);
    });

    it('generates secure UUID for missing, empty, or whitespace request ID', () => {
      const id1 = normalizeRequestId(undefined);
      const id2 = normalizeRequestId('');
      const id3 = normalizeRequestId('   ');
      expect(typeof id1).toBe('string');
      expect(id1.length).toBeGreaterThan(10);
      expect(typeof id2).toBe('string');
      expect(id2.length).toBeGreaterThan(10);
      expect(typeof id3).toBe('string');
      expect(id3.length).toBeGreaterThan(10);
    });

    it('rejects excessively long or malformed request IDs (CR/LF injection, control characters)', () => {
      const tooLong = 'a'.repeat(200);
      const withCRLF = 'trace-id\r\nX-Injected: true';
      const withSpaces = 'trace id with spaces';
      const id1 = normalizeRequestId(tooLong);
      const id2 = normalizeRequestId(withCRLF);
      const id3 = normalizeRequestId(withSpaces);
      expect(id1).not.toBe(tooLong);
      expect(id2).not.toBe(withCRLF);
      expect(id3).not.toBe(withSpaces);
      expect(id1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });
  });

  describe('End-to-End HTTP Logging Integration with Sensitive Data Exposure Prevention', () => {
    it('returns x-request-id in response header and never leaks sensitive query params in logs', async () => {
      process.env.ENABLE_TEST_LOGS = 'true';
      try {
        const secretToken = 'TEST_SECRET_TOKEN_DO_NOT_LEAK_999';
        const res = await request(app)
          .get(`/api/v1?token=${secretToken}&page=1`)
          .set('x-request-id', 'test-client-id-100');

        expect(res.status).toBe(200);
        expect(res.headers['x-request-id']).toBe('test-client-id-100');

        const logCalls = logSpy.mock.calls.map((call) => call[0]).join('\n');
        expect(logCalls).not.toContain(secretToken);
        expect(logCalls).toContain('[REDACTED]');
      } finally {
        delete process.env.ENABLE_TEST_LOGS;
      }
    });

    it('safely handles error requests and preserves request correlation', async () => {
      const res = await request(app)
        .get('/api/v1/does-not-exist')
        .set('x-request-id', 'err-trace-555');

      expect(res.status).toBe(404);
      expect(res.headers['x-request-id']).toBe('err-trace-555');
    });
  });
});
