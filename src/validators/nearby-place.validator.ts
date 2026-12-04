
import { z } from 'zod';
import { emptyQuery, uuid } from './common.validator';
import { NEARBY_PLACE_TYPES } from '../models/nearby-place.model';

const name = z.string().trim().min(1).max(255);
const distanceKm = z.number().min(0);
const relatedVillageId = uuid.nullable();

const createNearbyPlaceBody = z
  .object({
    name,
    type: z.enum(NEARBY_PLACE_TYPES),
    relatedVillageId: relatedVillageId.optional(),
    distanceKm: distanceKm.nullable().optional(),
  })
  .strict();

const updateNearbyPlaceBody = z
  .object({
    name: name.optional(),
    type: z.enum(NEARBY_PLACE_TYPES).optional(),
    relatedVillageId: relatedVillageId.optional(),
    distanceKm: distanceKm.nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const nearbyPlacesParamsSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({
    villageId: uuid,
  }),
  query: emptyQuery,
});

export const nearbyPlaceParamsSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({
    villageId: uuid,
    placeId: uuid,
  }),
  query: emptyQuery,
});

export const createNearbyPlaceSchema = z.object({
  body: createNearbyPlaceBody,
  params: z.object({
    villageId: uuid,
  }),
  query: emptyQuery,
});

export const updateNearbyPlaceSchema = z.object({
  body: updateNearbyPlaceBody,
  params: z.object({
    villageId: uuid,
    placeId: uuid,
  }),
  query: emptyQuery,
});
