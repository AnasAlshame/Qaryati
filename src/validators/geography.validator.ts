import { z } from 'zod';
import { emptyQuery, uuid } from './common.validator';

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
// Negative values are valid (Jordan Valley / Dead Sea area).
const elevationMeters = z.number().min(-500).max(3000);
const areaKm2 = z.number().positive();
const locationDescription = z.string().trim().min(1).max(5000);

export const villageGeographyIdSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ villageId: uuid }),
  query: emptyQuery,
});

// PUT replaces the whole geography record, so latitude and longitude are
// required and omitted optional fields are stored as null.
// coordinatesSource is not accepted: .strict() rejects it with a validation error.
export const upsertGeographySchema = z.object({
  body: z
    .object({
      latitude,
      longitude,
      locationDescription: locationDescription.nullable().optional(),
      elevationMeters: elevationMeters.nullable().optional(),
      areaKm2: areaKm2.nullable().optional(),
    })
    .strict(),
  params: z.object({ villageId: uuid }),
  query: emptyQuery,
});
