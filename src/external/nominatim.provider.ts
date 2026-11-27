// src/external/nominatim.provider.ts

import { geocoderConfig } from './geocoder.config';
import { GeocodingCache } from './geocoding-cache';
import { RequestThrottle } from './request-throttle';
import {
  ExternalServiceError,
  ExternalServiceInvalidResponseError,
  ExternalServiceRejectedError,
  ExternalServiceTimeoutError,
  ExternalServiceUnavailableError,
  ExternalServiceRateLimitedError,
} from './external-service-error';
import type {
  GeocodingProvider,
  GeocodeQuery,
  GeocodeResult,
} from './geocoding-provider.interface';

interface NominatimRawResponse {
  lat: string;
  lon: string;
  display_name: string;
}

const NOMINATIM_ATTRIBUTION = '© OpenStreetMap contributors, ODbL';
const NOMINATIM_NAME = 'nominatim';

export class NominatimProvider implements GeocodingProvider {
  public readonly name = NOMINATIM_NAME;

  private readonly throttle: RequestThrottle;
  private readonly cache: GeocodingCache<GeocodeResult[]>;

  constructor() {
    this.throttle = new RequestThrottle(geocoderConfig.minIntervalMs);
    this.cache = new GeocodingCache<GeocodeResult[]>(
      geocoderConfig.cacheTtlSeconds * 1000,
      geocoderConfig.cacheMaxEntries,
    );
  }

  async geocode(query: GeocodeQuery): Promise<GeocodeResult[]> {
    const cacheKey = this.buildCacheKey(query);
    const cached = this.cache.get(cacheKey);
    
    if (cached) {
      console.log(`[Nominatim] Returning CACHED result for: "${query.query}"`);
      return cached;
    }

    console.log(`[Nominatim] Fetching from API for: "${query.query}"`);
    const raw = await this.fetchWithRetry(query);
    
    // هاد اللوج هو الأهم عشان نعرف شو رجع من Nominatim
    console.log(`[Nominatim] Raw response from API:`, JSON.stringify(raw, null, 2));

    const results: GeocodeResult[] = [];
    for (const item of raw) {
      const lat = Number(item.lat);
      const lng = Number(item.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        throw new ExternalServiceInvalidResponseError(
          'Geocoding provider returned non-numeric coordinates',
        );
      }
      results.push({
        latitude: lat,
        longitude: lng,
        displayName: item.display_name,
        provider: this.name,
        attribution: NOMINATIM_ATTRIBUTION,
      });
    }

    this.cache.set(cacheKey, results);
    return results;
  }

  private buildCacheKey(query: GeocodeQuery): string {
    return [
      query.query.trim().toLowerCase(),
      query.limit ?? 1,
      (query.countryCodes ?? []).sort().join(','),
      query.language ?? '',
    ].join('|');
  }

  private async fetchWithRetry(
    query: GeocodeQuery,
  ): Promise<NominatimRawResponse[]> {
    let lastError: unknown;

    for (let attempt = 0; attempt <= geocoderConfig.maxRetries; attempt += 1) {
      try {
        return await this.throttle.run(() => this.fetchOnce(query));
      } catch (err) {
        lastError = err;
        if (!(err instanceof ExternalServiceError && err.retryable)) {
          throw err;
        }
        const backoff = geocoderConfig.minIntervalMs * 2 ** attempt;
        console.warn(`[Nominatim] Attempt ${attempt + 1} failed. Retrying in ${backoff}ms...`);
        await new Promise((resolve) => setTimeout(resolve, backoff));
      }
    }

    throw new ExternalServiceUnavailableError(
      `Geocoding provider failed after ${geocoderConfig.maxRetries + 1} attempts`,
    );
  }

  private async fetchOnce(
    query: GeocodeQuery,
  ): Promise<NominatimRawResponse[]> {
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

    console.log(`[Nominatim] Sending HTTP request to: ${url.toString()}`);

    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      geocoderConfig.timeoutMs,
    );

    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': geocoderConfig.userAgent,
          Accept: 'application/json',
        },
        signal: controller.signal,
      });

      console.log(`[Nominatim] Response HTTP Status: ${response.status}`);

      if (response.status === 429) {
        throw new ExternalServiceRateLimitedError();
      }

      if (response.status === 404) {
        return [];
      }

      if (response.status >= 500) {
        const body = await response.text().catch(() => '');
        throw new ExternalServiceUnavailableError(
          `Geocoding provider returned ${response.status}: ${body.slice(0, 200)}`,
        );
      }

      if (!response.ok) {
        throw new ExternalServiceRejectedError(
          `Geocoding provider rejected the request (status ${response.status})`,
        );
      }

      return (await response.json()) as NominatimRawResponse[];
    } catch (err) {
      if (err instanceof ExternalServiceError) throw err;

      if (err instanceof Error && err.name === 'AbortError') {
        console.error('[Nominatim] Request timed out');
        throw new ExternalServiceTimeoutError();
      }

      console.error('[Nominatim] Network Error:', err);
      throw new ExternalServiceUnavailableError(
        'Network error while calling geocoding provider',
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}