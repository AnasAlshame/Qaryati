import { z } from 'zod';
import { HERITAGE_CATEGORIES } from '../models/heritage-item.model';
import { emptyParams, emptyQuery, uuid } from './common.validator';
import { sourceReferencesSchema } from './source-reference.validator';

export const createHeritageItemSchema = z.object({
  body: z
    .object({
      villageId: uuid,
      category: z.enum(HERITAGE_CATEGORIES),
      name: z.string().trim().min(1, 'Name is required').max(255),
      description: z.string().trim().max(10000).nullable().optional(),
      sources: sourceReferencesSchema,
    })
    .strict(),
  params: emptyParams,
  query: emptyQuery,
});

export const listHeritageItemsSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ villageId: uuid }),
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      category: z.enum(HERITAGE_CATEGORIES).optional(),
    })
    .strict(),
});
