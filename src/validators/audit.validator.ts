import { z } from 'zod';
import { AUDIT_ACTIONS } from '../interfaces/audit.interface';
import { emptyParams, uuid } from './common.validator';

export const listAuditLogsSchema = z.object({
  body: z.object({}).passthrough().optional(),
  params: emptyParams,
  query: z
    .object({
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(50),
      entityType: z.string().trim().min(1).max(100).optional(),
      entityId: z.string().trim().min(1).max(64).optional(),
      villageId: uuid.optional(),
      actorId: z.string().trim().min(1).max(64).optional(),
      action: z.enum(AUDIT_ACTIONS).optional(),
    })
    .strict(),
});
