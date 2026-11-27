import { z } from 'zod';
// Side-effect import: env.ts loads dotenv, so process.env is populated below.
// بدل: import './env';
import '../config/env';

// Defaults follow the Nominatim usage policy (max 1 request/second, identifying
// User-Agent). Override locally through .env; never hard-code contact details here.
const geocoderEnvSchema = z.object({
  GEOCODER_BASE_URL: z.string().url().default('https://nominatim.openstreetmap.org'),
  GEOCODER_USER_AGENT: z
    .string()
    .trim()
    .min(10)
    .default('Qaryati-Backend/0.1 (An-Najah University course project)'),
  GEOCODER_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(5000),
  GEOCODER_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  // The policy limit is 1 request/second, so a lower value is rejected.
  GEOCODER_MIN_INTERVAL_MS: z.coerce.number().int().min(1000).default(1000),
  GEOCODER_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).default(86400),
  GEOCODER_CACHE_MAX_ENTRIES: z.coerce.number().int().min(1).max(10000).default(500),
});

const parsed = geocoderEnvSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join(', ');
  throw new Error(`Invalid geocoder configuration: ${details}`);
}

export const geocoderConfig = {
  baseUrl: parsed.data.GEOCODER_BASE_URL,
  userAgent: parsed.data.GEOCODER_USER_AGENT,
  timeoutMs: parsed.data.GEOCODER_TIMEOUT_MS,
  maxRetries: parsed.data.GEOCODER_MAX_RETRIES,
  minIntervalMs: parsed.data.GEOCODER_MIN_INTERVAL_MS,
  cacheTtlSeconds: parsed.data.GEOCODER_CACHE_TTL_SECONDS,
  cacheMaxEntries: parsed.data.GEOCODER_CACHE_MAX_ENTRIES,
} as const;
