import type { CoordinateSource } from '../models/geography.model';

// What the client may send on PUT /geography/:villageId.
// coordinatesSource is intentionally absent: provenance is set by the server.
export interface UpsertGeographyInput {
  latitude: number;
  longitude: number;
  locationDescription?: string | null;
  elevationMeters?: number | null;
  areaKm2?: number | null;
}

// What the repository stores (every field resolved, no `undefined`).
export interface GeographyValues {
  latitude: number;
  longitude: number;
  locationDescription: string | null;
  elevationMeters: number | null;
  areaKm2: number | null;
  coordinatesSource: CoordinateSource;
}
