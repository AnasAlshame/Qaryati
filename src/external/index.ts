// src/external/index.ts

export { geocoderConfig } from './geocoder.config';
export {
  ExternalServiceError,
  ExternalServiceTimeoutError,
  ExternalServiceUnavailableError,
  ExternalServiceRejectedError,
  ExternalServiceInvalidResponseError,
  ExternalServiceRateLimitedError,
} from './external-service-error';
export { RequestThrottle } from './request-throttle';
export { GeocodingCache } from './geocoding-cache';
export { NominatimProvider } from './nominatim.provider';
export { createGeocoder, geocoder } from './geocoder';
export type { Geocoder } from './geocoder';
export type {
  GeocodingProvider,
  GeocodeQuery,
  GeocodeResult,
} from './geocoding-provider.interface';