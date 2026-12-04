import { z } from 'zod';
import { emptyParams, emptyQuery, uuid } from './common.validator';

const postgresInteger = z.number().int().max(2_147_483_647);
const populationBody = z.object({
  villageId: uuid,
  sourceId: uuid,
  year: postgresInteger.positive(),
  population: postgresInteger.nonnegative(),
}).strict();

export type PopulationInput = z.infer<typeof populationBody>;

export const createPopulationSchema = z.object({
  body: populationBody,
  params: emptyParams,
  query: emptyQuery,
});

export const listPopulationSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ villageId: uuid }),
  query: emptyQuery,
});

export const updatePopulationSchema = z.object({
  body: populationBody,
  params: z.object({ id: uuid }),
  query: emptyQuery,
});

export const deletePopulationSchema = updatePopulationSchema.extend({
  body: z.object({}).passthrough().optional(),
});
