import type { LANDMARK_TYPES } from '../models/landmark.model';
import type { SourceReference } from './source-reference.interface';

export type LandmarkType = (typeof LANDMARK_TYPES)[number];

export interface CreateLandmarkInput {
  villageId: string;
  type: LandmarkType;
  name: string;
  description?: string | null;
  historicalPeriod?: string | null;
  coordinates?: { latitude: number; longitude: number } | null;
  sources?: SourceReference[];
}

export interface ListLandmarksInput {
  page: number;
  limit: number;
  type?: LandmarkType;
}
