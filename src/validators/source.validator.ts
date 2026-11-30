import { z } from 'zod';
import { emptyParams, emptyQuery } from './common.validator';

const sourceText = z.string().trim().regex(/^[^\u0000]*$/, 'Must not contain a NUL character');

export const sourceInput = z.object({
  title: sourceText.min(1).max(255),
  url: sourceText.url().regex(/^https?:\/\//i, 'Must be an HTTP or HTTPS URL').nullish(),
  reference: sourceText.min(1).nullish(),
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
