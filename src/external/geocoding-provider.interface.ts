// The port the application depends on. Nothing outside src/clients knows which
// concrete provider (Nominatim, a commercial API, a self-hosted instance) is used.
export interface GeocodeQuery {
  // Free-text place name, for example "Salem, Nablus".
  query: string;
  // Maximum number of results (default 1).
  limit?: number;
  // Optional ISO 3166-1 alpha-2 country filter.
  countryCodes?: string[];
  // Preferred language for returned names, for example "ar" or "en".
  language?: string;
}

export interface GeocodeResult {
  latitude: number;
  longitude: number;
  displayName: string;
  provider: string;
  // Attribution text that must accompany the data when it is displayed.
  attribution: string;
}

export interface GeocodingProvider {
  readonly name: string;
  geocode(query: GeocodeQuery): Promise<GeocodeResult[]>;
}
