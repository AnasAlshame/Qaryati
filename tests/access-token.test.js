
const jwt = require('jsonwebtoken');

const {
  signAccessToken,
  verifyAccessToken,
} = require('../src/utils/access-token');

const userId =
  '11111111-1111-4111-8111-111111111111';

const secret =
  'qaryati-test-only-signing-secret-2026-secure-key';

const otherSecret =
  'another-test-only-signing-secret-2026-secure';

describe('JWT Access Tokens', () => {
  it('creates and verifies a valid token', () => {
    const token = signAccessToken(userId, secret);

    expect(typeof token).toBe('string');

    expect(
      verifyAccessToken(token, secret),
    ).toBe(userId);
  });

  it('uses HS256 and a 15-minute expiration', () => {
    const token = signAccessToken(userId, secret);

    const decoded = jwt.decode(token, {
      complete: true,
    });

    expect(decoded.header.alg).toBe('HS256');
    expect(decoded.payload.exp - decoded.payload.iat)
      .toBe(900);
  });

  it('does not expose user roles or credentials', () => {
    const token = signAccessToken(userId, secret);
    const payload = jwt.decode(token);

    expect(payload.sub).toBe(userId);
    expect(payload.role).toBeUndefined();
    expect(payload.password).toBeUndefined();
    expect(payload.passwordHash).toBeUndefined();
  });

  it('rejects a token signed with another secret', () => {
    const token = signAccessToken(
      userId,
      otherSecret,
    );

    expect(
      verifyAccessToken(token, secret),
    ).toBeNull();
  });

  it('rejects an expired token', () => {
    const token = jwt.sign({}, secret, {
      algorithm: 'HS256',
      expiresIn: -1,
      subject: userId,
      issuer: 'qaryati-api',
      audience: 'qaryati-client',
    });

    expect(
      verifyAccessToken(token, secret),
    ).toBeNull();
  });

  it('rejects an incorrect issuer', () => {
    const token = jwt.sign({}, secret, {
      algorithm: 'HS256',
      expiresIn: '15m',
      subject: userId,
      issuer: 'untrusted-issuer',
      audience: 'qaryati-client',
    });

    expect(
      verifyAccessToken(token, secret),
    ).toBeNull();
  });

  it('rejects an incorrect audience', () => {
    const token = jwt.sign({}, secret, {
      algorithm: 'HS256',
      expiresIn: '15m',
      subject: userId,
      issuer: 'qaryati-api',
      audience: 'wrong-client',
    });

    expect(
      verifyAccessToken(token, secret),
    ).toBeNull();
  });

  it('rejects a tampered token', () => {
    const token = signAccessToken(userId, secret);
    const parts = token.split('.');

    const modifiedPayload =
      Buffer.from(
        JSON.stringify({ sub: 'attacker' }),
      ).toString('base64url');

    const tampered = [
      parts[0],
      modifiedPayload,
      parts[2],
    ].join('.');

    expect(
      verifyAccessToken(tampered, secret),
    ).toBeNull();
  });

  it('rejects invalid user identifiers', () => {
    expect(() =>
      signAccessToken('invalid-id', secret),
    ).toThrow('Invalid user ID');
  });

  it('rejects weak signing secrets', () => {
    expect(() =>
      signAccessToken(userId, 'short'),
    ).toThrow('JWT_SECRET');
  });

  it('rejects malformed and oversized tokens', () => {
    expect(
      verifyAccessToken('invalid-token', secret),
    ).toBeNull();

    expect(
      verifyAccessToken('A'.repeat(5000), secret),
    ).toBeNull();
  });
});
