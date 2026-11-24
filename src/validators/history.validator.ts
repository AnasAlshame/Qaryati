import { z } from 'zod';
import { HISTORICAL_EVENT_CERTAINTY } from '../models/historical-event.model';
import { daysInMonth, isEndBeforeStart, isInFuture } from '../utils/partial-date';
import { emptyParams, emptyQuery, uuid } from './common.validator';
import { sourceReferencesSchema } from './source-reference.validator';

/** A date known only to the stated precision: year, year+month, or year+month+day. */
export const partialDateSchema = z
  .object({
    year: z
      .number({ invalid_type_error: 'Year must be a number' })
      .int()
      .min(-10000)
      .max(9999)
      .refine((year) => year !== 0, 'Year 0 does not exist; use -1 for 1 BCE'),
    month: z.number().int().min(1).max(12).optional(),
    day: z.number().int().min(1).max(31).optional(),
  })
  .strict()
  .superRefine((date, ctx) => {
    if (date.day !== undefined && date.month === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['day'], message: 'Day requires month' });
    }
    if (
      date.day !== undefined &&
      date.month !== undefined &&
      date.day > daysInMonth(date.year, date.month)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['day'],
        message: 'Day does not exist in the given month',
      });
    }
    if (isInFuture(date)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Historical dates cannot be in the future',
      });
    }
  });

const overviewBody = z
  .object({
    entryType: z.literal('OVERVIEW'),
    villageId: uuid,
    summary: z.string().trim().min(1, 'Summary is required').max(20000),
    baseRevision: z.number().int().min(1).nullable().optional(),
    sources: sourceReferencesSchema,
  })
  .strict();

const eventBody = z
  .object({
    entryType: z.literal('EVENT'),
    villageId: uuid,
    title: z.string().trim().min(1, 'Title is required').max(255),
    description: z.string().trim().max(10000).nullable().optional(),
    startDate: partialDateSchema,
    endDate: partialDateSchema.nullable().optional(),
    isApproximate: z.boolean().optional(),
    certainty: z.enum(HISTORICAL_EVENT_CERTAINTY).optional(),
    sources: sourceReferencesSchema,
  })
  .strict();

export const createHistoryEntrySchema = z.object({
  body: z
    .discriminatedUnion('entryType', [overviewBody, eventBody], {
      errorMap: (issue, ctx) =>
        issue.code === z.ZodIssueCode.invalid_union_discriminator
          ? { message: "entryType must be 'OVERVIEW' or 'EVENT'" }
          : { message: ctx.defaultError },
    })
    .superRefine((body, ctx) => {
      if (body.entryType === 'EVENT' && body.endDate && isEndBeforeStart(body.startDate, body.endDate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endDate'],
          message: 'End date cannot be before start date',
        });
      }
    }),
  params: emptyParams,
  query: emptyQuery,
});

export const getHistorySchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: z.object({ villageId: uuid }),
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    })
    .strict(),
});
