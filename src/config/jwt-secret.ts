
import './env';

const MIN_SECRET_BYTES = 32;

export const getJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET;

  if (
    !secret ||
    Buffer.byteLength(secret, 'utf8') < MIN_SECRET_BYTES
  ) {
    throw new Error(
      'JWT_SECRET must contain at least 32 bytes',
    );
  }

  return secret;
};

// Fail fast during authentication module loading, before the HTTP server starts.
// Existing callers still use getJwtSecret() for runtime validation.
void getJwtSecret();
