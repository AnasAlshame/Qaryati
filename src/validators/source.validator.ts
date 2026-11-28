import { z } from 'zod';
import { emptyParams, emptyQuery } from './common.validator';

export const sourceInput = z.object({
  title: z.string().trim().min(1).max(255),
  url: z.string().trim().url().regex(/^https?:\/\//i, 'Must be an HTTP or HTTPS URL').nullish(),
  reference: z.string().trim().min(1).nullish(),
}).strict().refine(({ url, reference }) => Boolean(url || reference), {
  message: 'At least one of url or reference is required',
});

export const createSourceSchema = z.object({
  body: z.unknown(),
  params: emptyParams,
  query: emptyQuery,
});

export const listSourcesSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: emptyParams,
  query: emptyQuery,
});
