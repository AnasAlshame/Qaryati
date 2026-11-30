import type { Request, Response } from 'express';
import { listAuditLogs, type ListAuditLogsInput } from '../services/audit.service';
import { sendSuccess } from '../utils/api-response';

export const getAuditLogs = async (req: Request, res: Response) => {
  const result = await listAuditLogs(req.validated.query as unknown as ListAuditLogsInput);
  return sendSuccess(res, result.entries, { pagination: result.pagination });
};
