const { z } = require('zod');

const uuid = z.string().uuid('Must be a valid UUID');
const arabicName = z
  .string()
  .trim()
  .min(1, 'Arabic name is required')
  .max(255)
  .regex(/[\u0600-\u06FF]/, 'Arabic name must contain Arabic characters');
const englishName = z
  .string()
  .trim()
  .min(1, 'English name cannot be empty')
  .max(255)
  .regex(/[A-Za-z]/, 'English name must contain Latin characters');

const emptyParams = z.object({});
const emptyQuery = z.object({});
const manageableNameType = z.enum([
  'ALTERNATIVE',
  'HISTORICAL',
  'TRANSLITERATION',
  'FORMER',
]);
const languageCode = z
  .string()
  .trim()
  .regex(/^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/, 'Invalid language code');
const villageName = z.string().trim().min(1).max(255);

const createVillageSchema = z.object({
  body: z
    .object({
      currentNameAr: arabicName,
      currentNameEn: englishName.optional(),
      nameOrigin: z.string().trim().max(5000).nullable().optional(),
      governorateId: uuid,
    })
    .strict(),
  params: emptyParams,
  query: emptyQuery,
});

const updateVillageSchema = z.object({
  body: z
    .object({
      currentNameAr: arabicName.optional(),
      currentNameEn: englishName.nullable().optional(),
      nameOrigin: z.string().trim().max(5000).nullable().optional(),
      governorateId: uuid.optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'At least one field must be provided',
    }),
  params: z.object({ id: uuid }),
  query: emptyQuery,
});

const villageIdSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ id: uuid }),
  query: emptyQuery,
});

const listVillagesSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: emptyParams,
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      search: z.string().trim().min(1).max(100).optional(),
      governorateId: uuid.optional(),
      sort: z.enum(['name', 'createdAt', 'updatedAt']).default('name'),
      order: z.enum(['asc', 'desc']).default('asc'),
    })
    .strict(),
});

const listVillageNamesSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ id: uuid }),
  query: emptyQuery,
});

const createVillageNameSchema = z.object({
  body: z
    .object({
      name: villageName,
      language: languageCode,
      type: manageableNameType,
    })
    .strict(),
  params: z.object({ id: uuid }),
  query: emptyQuery,
});

const updateVillageNameSchema = z.object({
  body: z
    .object({
      name: villageName.optional(),
      language: languageCode.optional(),
      type: manageableNameType.optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, {
      message: 'At least one field must be provided',
    }),
  params: z.object({ id: uuid, nameId: uuid }),
  query: emptyQuery,
});

const villageNameIdSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ id: uuid, nameId: uuid }),
  query: emptyQuery,
});

module.exports = {
  createVillageSchema,
  updateVillageSchema,
  villageIdSchema,
  listVillagesSchema,
  listVillageNamesSchema,
  createVillageNameSchema,
  updateVillageNameSchema,
  villageNameIdSchema,
};
