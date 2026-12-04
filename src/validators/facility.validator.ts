import { z } from 'zod';
import { FACILITY_CATEGORIES } from '../models/facility.model';
import { emptyParams, emptyQuery, uuid, arabicName as sharedArabicName, englishName as sharedEnglishName } from './common.validator';

const arabicName = sharedArabicName(150);

const englishName = sharedEnglishName(150).nullable().optional();

const description = z
  .string()
  .trim()
  .max(5000, 'Description must not exceed 5000 characters')
  .nullable()
  .optional();

const addressAr = z
  .string()
  .trim()
  .min(1, 'Address cannot be empty')
  .max(255, 'Address must not exceed 255 characters')
  .nullable()
  .optional();

const contactPhone = z
  .string()
  .trim()
  .regex(
    /^(?=(?:\D*\d){5,})\+?[0-9\s().-]{5,30}$/,
    'Invalid contact phone format',
  )
  .nullable()
  .optional();

const category = z.enum(FACILITY_CATEGORIES);

const createBody = z
  .object({
    villageId: uuid,
    nameAr: arabicName,
    nameEn: englishName,
    category,
    description,
    addressAr,
    contactPhone,
  })
  .strict();

const updateBody = z
  .object({
    nameAr: arabicName.optional(),
    nameEn: englishName,
    category: category.optional(),
    description,
    addressAr,
    contactPhone,
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    'At least one field is required',
  );

const facilityParams = z
  .object({
    facilityId: uuid,
  })
  .strict();

const optionalReadBody = z
  .object({})
  .passthrough()
  .optional();

export const listFacilitiesSchema = z.object({
  body: optionalReadBody,
  params: emptyParams,
  query: z
    .object({
      villageId: uuid,
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      category: category.optional(),
    })
    .strict(),
});

export const facilityIdSchema = z.object({
  body: optionalReadBody,
  params: facilityParams,
  query: emptyQuery,
});

export const createFacilitySchema = z.object({
  body: createBody,
  params: emptyParams,
  query: emptyQuery,
});

export const updateFacilitySchema = z.object({
  body: updateBody,
  params: facilityParams,
  query: emptyQuery,
});
