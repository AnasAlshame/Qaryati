// src/external/nominatim.provider.ts

import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { geocoderConfig } from './geocoder.config';
import { GeocodingCache } from './geocoding-cache';
import { RequestThrottle } from './request-throttle';
import {
  ExternalServiceError,
  ExternalServiceInvalidResponseError,
  ExternalServiceRateLimitedError,
  ExternalServiceRejectedError,
  ExternalServiceTimeoutError,
  ExternalServiceUnavailableError,
} from './external-service-error';
import type {
  GeocodingProvider,
  GeocodeQuery,
  GeocodeResult,
} from './geocoding-provider.interface';

const NOMINATIM_NAME = 'nominatim';
const NOMINATIM_ATTRIBUTION = '© OpenStreetMap contributors, ODbL';

// Validate what the provider sends instead of casting it.
const placesSchema = z.array(
  z.object({
    lat: z.coerce.number().min(-90).max(90),
    lon: z.coerce.number().min(-180).max(180),
    display_name: z.string().min(1),
  }),
);

type NominatimPlace = z.infer<typeof placesSchema>[number];

// Structured JSON lines. Never log raw provider payloads or response bodies.
const log = (
  level: 'info' | 'warn',
  message: string,
  meta: Record<string, unknown> = {},
): void => {
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    provider: NOMINATIM_NAME,
    ...meta,
  });
  if (level === 'warn') console.warn(line);
  else console.log(line);
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

// Callers get copies, so mutating a result can never corrupt the cache.
const copyResults = (results: GeocodeResult[]): GeocodeResult[] =>
  results.map((result) => ({ ...result }));

export class NominatimProvider implements GeocodingProvider {
  public readonly name = NOMINATIM_NAME;

  private readonly throttle: RequestThrottle;
  private readonly cache: GeocodingCache<GeocodeResult[]>;
  private readonly inFlight = new Map<string, Promise<GeocodeResult[]>>();

  constructor() {
    this.throttle = new RequestThrottle(geocoderConfig.minIntervalMs);
    this.cache = new GeocodingCache<GeocodeResult[]>(
      geocoderConfig.cacheTtlSeconds * 1000,
      geocoderConfig.cacheMaxEntries,
    );
  }

  async geocode(query: GeocodeQuery): Promise<GeocodeResult[]> {
    const cacheKey = this.buildCacheKey(query);
    // One id per geocode call, shared by every log line of that call.
    const requestId = randomUUID();

    const cached = this.cache.get(cacheKey);
    if (cached) {
      log('info', 'geocode.cache_hit', { requestId });
      return copyResults(cached);
    }

    // Identical concurrent lookups share one provider request.
    const pending = this.inFlight.get(cacheKey);
    if (pending) return copyResults(await pending);

    const request = this.lookup(query, cacheKey, requestId).finally(() => {
      this.inFlight.delete(cacheKey);
    });
    this.inFlight.set(cacheKey, request);
    return copyResults(await request);
  }

  private async lookup(
    query: GeocodeQuery,
    cacheKey: string,
    requestId: string,
  ): Promise<GeocodeResult[]> {
    const places = await this.fetchWithRetry(query, requestId);

    const results: GeocodeResult[] = places.map((place) => ({
      latitude: place.lat,
      longitude: place.lon,
      displayName: place.display_name,
      provider: this.name,
      attribution: NOMINATIM_ATTRIBUTION,
    }));

    // Only successful lookups (including empty ones) are cached, never errors.
    this.cache.set(cacheKey, results);
    return results;
  }

  private buildCacheKey(query: GeocodeQuery): string {
    return [
      query.query.trim().replace(/\s+/g, ' ').toLowerCase(),
      query.limit ?? 1,
      [...(query.countryCodes ?? [])].sort().join(','),
      query.language ?? '',
    ].join('|');
  }

  private async fetchWithRetry(
    query: GeocodeQuery,
    requestId: string,
  ): Promise<NominatimPlace[]> {
    // GET is idempotent, so repeating it after a timeout or 5xx is safe.
    // Every attempt goes through the throttle, so retries respect the rate limit.
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await this.throttle.run(() => this.fetchOnce(query, requestId));
      } catch (error) {
        // Rethrow the original error on the last attempt (a timeout stays a 504).
        if (
          !(error instanceof ExternalServiceError) ||
          !error.retryable ||
          attempt >= geocoderConfig.maxRetries
        ) {
          throw error;
        }

        const delayMs = geocoderConfig.minIntervalMs * 2 ** attempt;
        log('warn', 'geocode.retry', {
          requestId,
          attempt: attempt + 1,
          delayMs,
          code: error.code,
        });
        await sleep(delayMs);
      }
    }
  }

  private async fetchOnce(
    query: GeocodeQuery,
    requestId: string,
  ): Promise<NominatimPlace[]> {
    const url = new URL('/search', geocoderConfig.baseUrl);
    url.searchParams.set('q', query.query);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', String(query.limit ?? 1));

    if (query.countryCodes?.length) {
      url.searchParams.set('countrycodes', query.countryCodes.join(','));
    }
    if (query.language) {
      url.searchParams.set('accept-language', query.language);
    }

    const startedAt = Date.now();
    let httpStatus: number | undefined;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), geocoderConfig.timeoutMs);

    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': geocoderConfig.userAgent,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      httpStatus = response.status;

      if (response.status === 429) throw new ExternalServiceRateLimitedError();
      if (response.status >= 500) throw new ExternalServiceUnavailableError();
      // Includes 404: /search answers 200 with [] when nothing matches, so a 404
      // means a wrong base URL and must not be hidden as "no results".
      if (!response.ok) {
        throw new ExternalServiceRejectedError(
          `Geocoding provider rejected the request (status ${response.status})`,
        );
      }

      const parsed = placesSchema.safeParse(await response.json());
      if (!parsed.success) throw new ExternalServiceInvalidResponseError();

      log('info', 'geocode.request', {
        requestId,
        httpStatus,
        durationMs: Date.now() - startedAt,
        resultCount: parsed.data.length,
      });
      return parsed.data;
    } catch (error) {
      const serviceError = this.toServiceError(error);
      log('warn', 'geocode.failed', {
        requestId,
        ...(httpStatus !== undefined ? { httpStatus } : {}),
        durationMs: Date.now() - startedAt,
        code: serviceError.code,
      });
      throw serviceError;
    } finally {
      clearTimeout(timeout);
    }
  }

  private toServiceError(error: unknown): ExternalServiceError {
    if (error instanceof ExternalServiceError) return error;
    if (error instanceof Error && error.name === 'AbortError') {
      return new ExternalServiceTimeoutError();
    }
    // response.json() throws SyntaxError on a malformed body.
    if (error instanceof SyntaxError) return new ExternalServiceInvalidResponseError();
    // Network-level failure (DNS, connection refused, reset).
    return new ExternalServiceUnavailableError();
  }
}