import { z } from 'zod';
import { uuid } from './common.validator';

// q lets an editor retry with another spelling (for example a different
// transliteration). It is an explicit, one-off search, never autocomplete.
export const geographySuggestionsSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ villageId: uuid }),
  query: z
    .object({
      q: z.string().trim().min(2).max(100).optional(),
      limit: z.coerce.number().int().min(1).max(5).default(5),
    })
    .strict(),
});
