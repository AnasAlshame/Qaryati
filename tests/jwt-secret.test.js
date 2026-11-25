const VALID_SECRET = 'person5-config-test-only-jwt-secret-2026-example';

const originalSecret = process.env.JWT_SECRET;

const loadFreshConfig = () => {
  let jwtConfig;
  jest.isolateModules(() => {
    jwtConfig = require('../src/config/jwt-secret');
  });
  return jwtConfig;
};

afterEach(() => {
  if (originalSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalSecret;
  }
});

describe('JWT secret fail-fast configuration', () => {
  it('accepts a sufficiently long configured secret', () => {
    process.env.JWT_SECRET = VALID_SECRET;
    const config = loadFreshConfig();
    expect(config.getJwtSecret()).toBe(VALID_SECRET);
  });

  it('rejects an empty secret when the module is imported', () => {
    process.env.JWT_SECRET = '';
    expect(loadFreshConfig).toThrow('JWT_SECRET must contain at least 32 bytes');
  });

  it('rejects a short secret when the module is imported', () => {
    process.env.JWT_SECRET = 'too-short';
    expect(loadFreshConfig).toThrow('JWT_SECRET must contain at least 32 bytes');
  });

  it('checks UTF-8 byte length rather than JavaScript character length', () => {
    process.env.JWT_SECRET = 'é'.repeat(15); // 30 UTF-8 bytes
    expect(loadFreshConfig).toThrow('JWT_SECRET must contain at least 32 bytes');
  });
});
