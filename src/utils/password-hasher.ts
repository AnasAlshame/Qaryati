
import {
  randomBytes,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';

const ALGORITHM = 'scrypt';
const COST = 32768;
const BLOCK_SIZE = 8;
const PARALLELISM = 1;
const SALT_LENGTH = 16;
const KEY_LENGTH = 64;
const MAX_MEMORY = 64 * 1024 * 1024;
const MAX_PASSWORD_BYTES = 1024;

const deriveKey = (
  password: string,
  salt: Buffer,
): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      KEY_LENGTH,
      {
        N: COST,
        r: BLOCK_SIZE,
        p: PARALLELISM,
        maxmem: MAX_MEMORY,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(derivedKey);
      },
    );
  });
};

const isValidPasswordInput = (
  password: unknown,
): password is string =>
  typeof password === 'string' &&
  Buffer.byteLength(password, 'utf8') <= MAX_PASSWORD_BYTES;

export const hashPassword = async (
  password: string,
): Promise<string> => {
  if (!isValidPasswordInput(password)) {
    throw new Error('Invalid password input');
  }

  const salt = randomBytes(SALT_LENGTH);
  const derivedKey = await deriveKey(password, salt);

  return [
    ALGORITHM,
    COST,
    BLOCK_SIZE,
    PARALLELISM,
    salt.toString('hex'),
    derivedKey.toString('hex'),
  ].join('$');
};

export const verifyPassword = async (
  password: string,
  encodedHash: string,
): Promise<boolean> => {
  if (
    !isValidPasswordInput(password) ||
    typeof encodedHash !== 'string'
  ) {
    return false;
  }

  const parts = encodedHash.split('$');

  if (parts.length !== 6) {
    return false;
  }

  const [
    algorithm,
    cost,
    blockSize,
    parallelism,
    saltHex,
    keyHex,
  ] = parts;

  if (
    algorithm !== ALGORITHM ||
    cost !== String(COST) ||
    blockSize !== String(BLOCK_SIZE) ||
    parallelism !== String(PARALLELISM) ||
    !saltHex ||
    !keyHex
  ) {
    return false;
  }

  if (
    !/^[0-9a-f]{32}$/.test(saltHex) ||
    !/^[0-9a-f]{128}$/.test(keyHex)
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, 'hex');
  const storedKey = Buffer.from(keyHex, 'hex');

  const derivedKey = await deriveKey(password, salt);

  return timingSafeEqual(storedKey, derivedKey);
};
