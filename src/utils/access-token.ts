
import jwt from 'jsonwebtoken';

const TOKEN_ISSUER = 'qaryati-api';
const TOKEN_AUDIENCE = 'qaryati-client';
const TOKEN_LIFETIME = '15m';
const MIN_SECRET_BYTES = 32;
const MAX_TOKEN_LENGTH = 4096;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const validateSecret = (secret: string): void => {
  if (
    typeof secret !== 'string' ||
    Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES
  ) {
    throw new Error(
      'JWT_SECRET must contain at least 32 bytes',
    );
  }
};

export const signAccessToken = (
  userId: string,
  secret: string,
): string => {
  validateSecret(secret);

  if (!UUID_PATTERN.test(userId)) {
    throw new Error('Invalid user ID');
  }

  return jwt.sign({}, secret, {
    algorithm: 'HS256',
    expiresIn: TOKEN_LIFETIME,
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
    subject: userId,
  });
};

export const verifyAccessToken = (
  token: string,
  secret: string,
): string | null => {
  validateSecret(secret);

  if (
    typeof token !== 'string' ||
    token.length === 0 ||
    token.length > MAX_TOKEN_LENGTH
  ) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
      maxAge: TOKEN_LIFETIME,
    });

    if (
      typeof decoded === 'string' ||
      typeof decoded.sub !== 'string' ||
      !UUID_PATTERN.test(decoded.sub)
    ) {
      return null;
    }

    return decoded.sub;
  } catch {
    return null;
  }
};
