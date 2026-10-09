const dotenv = require('dotenv');
const { z } = require('zod');

if (process.env.NODE_ENV === 'test') {
  dotenv.config({ path: '.env.test' });
}
dotenv.config();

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
  throw new Error(
    'DB_TEST_NAME is required in test mode and must differ from DB_NAME',
  );
}

module.exports = {
  env: {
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
  },
};
