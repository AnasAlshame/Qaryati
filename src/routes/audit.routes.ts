import { Router } from 'express';
import { getAuditLogs } from '../controllers/audit.controller';
import { requireAdmin } from '../middleware/access-policy';
import { validateRequest } from '../middleware/validate-request';
import { asyncHandler } from '../utils/async-handler';
import { listAuditLogsSchema } from '../validators/audit.validator';

// Read-only by design: no route creates, edits or deletes audit entries, and the
// table itself rejects UPDATE and DELETE (migration 20261130000300).
export const auditRouter = Router();

auditRouter.get('/', requireAdmin, validateRequest(listAuditLogsSchema), asyncHandler(getAuditLogs));
