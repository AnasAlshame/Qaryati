import { z } from 'zod';

const optionalText = (max: number) => z.string().trim().min(1).max(max).optional();

/** Inline citation metadata; see SourceReference for the Person 3 migration path. */
export const sourceReferenceSchema = z
  .object({
    title: z.string().trim().min(1, 'Source title is required').max(500),
    author: optionalText(255),
    publisher: optionalText(255),
    year: z
      .number()
      .int()
      .min(-10000)
      .refine((year) => year !== 0, 'Year 0 does not exist; use -1 for 1 BCE')
      .refine((year) => year <= new Date().getUTCFullYear(), 'Source year cannot be in the future')
      .optional(),
    url: z
      .string()
      .trim()
      .max(2048)
      .url('Source URL must be a valid URL')
      .refine((url) => /^https?:\/\//i.test(url), 'Source URL must use http or https')
      .optional(),
    pages: optionalText(50),
    note: optionalText(1000),
  })
  .strict();

export const sourceReferencesSchema = z
  .array(sourceReferenceSchema)
  .max(20, 'At most 20 sources can be attached')
  .optional();
