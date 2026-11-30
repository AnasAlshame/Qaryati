import { z } from 'zod';
import { LOCAL_AUTHORITY_TYPES } from '../models/local-authority.model';
import { emptyParams, emptyQuery, uuid } from './common.validator';

const arabicName = z
  .string()
  .trim()
  .min(1, 'Arabic name is required')
  .max(255)
  .regex(/[؀-ۿ]/, 'Arabic name must contain Arabic characters');
const englishName = z
  .string()
  .trim()
  .min(1, 'English name cannot be empty')
  .max(255)
  .regex(/[A-Za-z]/, 'English name must contain Latin characters');
const authorityType = z.enum(LOCAL_AUTHORITY_TYPES);
const readBody = z.object({}).passthrough().optional();

export const listGovernoratesSchema = z.object({
  body: readBody,
  params: emptyParams,
  query: emptyQuery,
});

export const listLocalAuthoritiesSchema = z.object({
  body: readBody,
  params: emptyParams,
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      governorateId: uuid.optional(),
      search: z.string().trim().min(1).max(100).optional(),
    })
    .strict(),
});

export const localAuthorityIdSchema = z.object({
  body: readBody,
  params: z.object({ id: uuid }),
  query: emptyQuery,
});

export const createLocalAuthoritySchema = z.object({
  body: z
    .object({
      governorateId: uuid,
      nameAr: arabicName,
      nameEn: englishName.nullable().optional(),
      authorityType,
    })
    .strict(),
  params: emptyParams,
  query: emptyQuery,
});

// governorateId is deliberately not updatable: villages reference the authority
// through (id, governorate_id), so moving it would detach or move those villages.
export const updateLocalAuthoritySchema = z.object({
  body: z
    .object({
      nameAr: arabicName.optional(),
      nameEn: englishName.nullable().optional(),
      authorityType: authorityType.optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'At least one field must be provided',
    }),
  params: z.object({ id: uuid }),
  query: emptyQuery,
});
