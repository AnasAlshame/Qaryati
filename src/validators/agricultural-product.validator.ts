
import { z } from 'zod';
import { emptyQuery, uuid, arabicName as sharedArabicName, englishName as sharedEnglishName } from './common.validator';

const arabicName = sharedArabicName(150);

const englishName = sharedEnglishName(150);

const description = z
  .string()
  .trim()
  .max(5000, 'Description must not exceed 5000 characters')
  .nullable();

const villageParams = z
  .object({
    villageId: uuid,
  })
  .strict();

const productParams = z
  .object({
    villageId: uuid,
    productId: uuid,
  })
  .strict();

const readBody = z
  .object({})
  .passthrough()
  .optional();

export const createAgriculturalProductSchema =
  z.object({
    body: z
      .object({
        nameAr: arabicName,
        nameEn: englishName.nullable().optional(),
        description: description.optional(),
      })
      .strict(),

    params: villageParams,
    query: emptyQuery,
  });

export const updateAgriculturalProductSchema =
  z.object({
    body: z
      .object({
        nameAr: arabicName.optional(),
        nameEn: englishName.nullable().optional(),
        description: description.optional(),
      })
      .strict()
      .refine(
        (body) => Object.keys(body).length > 0,
        {
          message: 'At least one field must be provided',
        },
      ),

    params: productParams,
    query: emptyQuery,
  });

export const listAgriculturalProductsSchema =
  z.object({
    body: readBody,

    params: villageParams,

    query: z
      .object({
        page: z.coerce
          .number()
          .int()
          .min(1)
          .default(1),

        limit: z.coerce
          .number()
          .int()
          .min(1)
          .max(100)
          .default(20),
      })
      .strict(),
  });

export const agriculturalProductIdSchema =
  z.object({
    body: readBody,
    params: productParams,
    query: emptyQuery,
  });
