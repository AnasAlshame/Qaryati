import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV === 'test') dotenv.config({ path: '.env.test' });
dotenv.config();

const isExactHttpOrigin = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.origin === value;
  } catch {
    return false;
  }
};

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().max(65535).default(5432),
  DB_NAME: z.string().min(1),
  DB_TEST_NAME: z.string().min(1).optional(),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_LOGGING: z.enum(['true', 'false']).default('false'),
  DB_SSL: z.enum(['true', 'false']).default('false'),
  DB_POOL_MAX: z.coerce.number().int().positive().max(50).default(10),
  // Comma-separated exact browser origins (scheme://host[:port]). Empty = no cross-origin access.
  CORS_ALLOWED_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    .pipe(
      z.array(
        z.string().refine(isExactHttpOrigin, {
          message: 'must be exact http(s) origins like https://app.example.org (no "*", path or trailing slash)',
        }),
      ),
    ),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join(', ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

if (
  parsed.data.NODE_ENV === 'test' &&
  (!parsed.data.DB_TEST_NAME || parsed.data.DB_TEST_NAME === parsed.data.DB_NAME)
) {
  throw new Error('DB_TEST_NAME is required in test mode and must differ from DB_NAME');
}

export const env = {
  nodeEnv: parsed.data.NODE_ENV,
  port: parsed.data.PORT,
  database: {
    host: parsed.data.DB_HOST,
    port: parsed.data.DB_PORT,
    name:
      parsed.data.NODE_ENV === 'test' && parsed.data.DB_TEST_NAME
        ? parsed.data.DB_TEST_NAME
        : parsed.data.DB_NAME,
    user: parsed.data.DB_USER,
    password: parsed.data.DB_PASSWORD,
    logging: parsed.data.DB_LOGGING === 'true',
    ssl: parsed.data.DB_SSL === 'true',
    poolMax: parsed.data.DB_POOL_MAX,
  },
  cors: {
    allowedOrigins: parsed.data.CORS_ALLOWED_ORIGINS,
  },
} as const;
