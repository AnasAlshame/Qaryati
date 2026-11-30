import { z } from 'zod';
import { ECONOMIC_SECTORS } from '../models/economic-activity.model';
import { emptyQuery, uuid, arabicName as sharedArabicName, englishName as sharedEnglishName } from './common.validator';

const arabicName = sharedArabicName(150);

const englishName = sharedEnglishName(150).nullable().optional();

const description = z
  .string()
  .trim()
  .max(5000, 'Description must not exceed 5000 characters')
  .nullable()
  .optional();

const sector = z.enum(ECONOMIC_SECTORS);

const createBody = z
  .object({
    nameAr: arabicName,
    nameEn: englishName,
    sector,
    description,
  })
  .strict();

const updateBody = z
  .object({
    nameAr: arabicName.optional(),
    nameEn: englishName,
    sector: sector.optional(),
    description,
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one field is required',
  );

const listParams = z
  .object({
    villageId: uuid,
  })
  .strict();

const detailParams = z
  .object({
    villageId: uuid,
    activityId: uuid,
  })
  .strict();

const optionalReadBody = z
  .object({})
  .passthrough()
  .optional();

export const listEconomicActivitiesSchema = z.object({
  body: optionalReadBody,
  params: listParams,
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      sector: sector.optional(),
    })
    .strict(),
});

export const economicActivityIdSchema = z.object({
  body: optionalReadBody,
  params: detailParams,
  query: emptyQuery,
});

export const createEconomicActivitySchema = z.object({
  body: createBody,
  params: listParams,
  query: emptyQuery,
});

export const updateEconomicActivitySchema = z.object({
  body: updateBody,
  params: detailParams,
  query: emptyQuery,
});
