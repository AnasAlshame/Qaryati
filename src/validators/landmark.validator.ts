import { z } from 'zod';
import { LANDMARK_TYPES } from '../models/landmark.model';
import { emptyParams, emptyQuery, uuid } from './common.validator';
import { sourceReferencesSchema } from './source-reference.validator';

const coordinatesSchema = z
  .object({
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
  })
  .strict();

export const createLandmarkSchema = z.object({
  body: z
    .object({
      villageId: uuid,
      type: z.enum(LANDMARK_TYPES),
      name: z.string().trim().min(1, 'Name is required').max(255),
      description: z.string().trim().max(10000).nullable().optional(),
      historicalPeriod: z.string().trim().min(1).max(255).nullable().optional(),
      coordinates: coordinatesSchema.nullable().optional(),
      sources: sourceReferencesSchema,
    })
    .strict(),
  params: emptyParams,
  query: emptyQuery,
});

export const listLandmarksSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ villageId: uuid }),
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      type: z.enum(LANDMARK_TYPES).optional(),
    })
    .strict(),
});
