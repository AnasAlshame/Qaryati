import type {
  NearbyPlaceSource,
  NearbyPlaceType,
} from '../models/nearby-place.model';

// Data received from the client.
export interface CreateNearbyPlaceInput {
  name: string;
  type: NearbyPlaceType;
  relatedVillageId?: string | null;
  distanceKm?: number | null;
}

// Values stored by the repository.
export interface NearbyPlaceValues {
  villageId: string;
  relatedVillageId: string | null;
  name: string;
  type: NearbyPlaceType;
  distanceKm: number | null;
  source: NearbyPlaceSource;
}