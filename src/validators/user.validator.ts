import { z } from 'zod';
import { ROLE_CODES } from '../models/role.model';
import { emptyParams, emptyQuery, uuid } from './common.validator';

const booleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

export const listUsersSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: emptyParams,
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(20),
      role: z.enum(ROLE_CODES).optional(),
      isActive: booleanQuery.optional(),
    })
    .strict(),
});

export const updateUserAccessSchema = z.object({
  body: z
    .object({
      role: z.enum(ROLE_CODES).optional(),
      isActive: z.boolean().optional(),
    })
    .strict()
    .refine((body) => body.role !== undefined || body.isActive !== undefined, {
      message: 'Provide role and/or isActive',
    }),
  params: z.object({ id: uuid }),
  query: emptyQuery,
});
