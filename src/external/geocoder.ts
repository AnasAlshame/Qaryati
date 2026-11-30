// src/external/geocoder.ts

import { NominatimProvider } from './nominatim.provider';
import type {
  GeocodingProvider,
  GeocodeQuery,
  GeocodeResult,
} from './geocoding-provider.interface';

export interface Geocoder {
  geocode(query: GeocodeQuery): Promise<GeocodeResult[]>;
}

export function createGeocoder(provider?: GeocodingProvider): Geocoder {
  const impl = provider ?? new NominatimProvider();
  return {
    geocode: (query) => impl.geocode(query),
  };
}
// Single shared instance: the throttle and the cache must be process-wide.
export const geocoder: Geocoder = createGeocoder();