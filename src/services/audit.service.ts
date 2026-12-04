import type { Transaction } from 'sequelize';
import { AppError } from '../errors/app-error';
import type { AuditEntry } from '../interfaces/audit.interface';
import type { Pagination } from '../interfaces/pagination.interface';
import {
  AuditLogRepository,
  auditLogRepository,
  type AuditLogFilters,
} from '../repositories/audit-log.repository';

export const REDACTED = '[REDACTED]';
const SENSITIVE_KEY =
  /pass(word|wd)|secret|token|authorization|api[-_]?key|credential|cookie|session|hash/i;
const MAX_DEPTH = 6;

/** Recursively converts a value to JSON-safe data and redacts credential-like keys. */
export const sanitizeForAudit = (value: unknown, depth = 0): unknown => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return '[TRUNCATED]';
  if (Array.isArray(value)) return value.map((item) => sanitizeForAudit(item, depth + 1));
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      result[key] = SENSITIVE_KEY.test(key) ? REDACTED : sanitizeForAudit(nested, depth + 1);
    }
    return result;
  }
  if (typeof value === 'bigint') return value.toString();
  return value;
};

/** For updates, keeps only the fields whose values changed. */
const diff = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { before: Record<string, unknown>; after: Record<string, unknown> } => {
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      changedBefore[key] = before[key] ?? null;
      changedAfter[key] = after[key] ?? null;
    }
  }
  return { before: changedBefore, after: changedAfter };
};

/**
 * Shared audit trail for important modifications.
 *
 * `record` requires the caller's transaction so the audit row commits or rolls back
 * together with the change it describes. If recording fails, the error propagates and
 * the caller's transaction is rolled back.
 */
export class AuditService {
  constructor(private readonly repository: AuditLogRepository = auditLogRepository) {}

  async record(entry: AuditEntry, transaction: Transaction): Promise<void> {
    if (!transaction) {
      throw new AppError('Audit records must be written inside a transaction', 500, 'AUDIT_FAILED');
    }
    if (!entry.actor?.id) {
      throw new AppError('Audit actor is missing', 500, 'AUDIT_FAILED');
    }

    const before = sanitizeForAudit(entry.before) as Record<string, unknown> | null;
    const after = sanitizeForAudit(entry.after) as Record<string, unknown> | null;
    const changes =
      entry.action === 'UPDATE' && before && after ? diff(before, after) : { before, after };

    await this.repository.create(
      {
        actorId: entry.actor.id,
        actorRole: entry.actor.role ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        villageId: entry.villageId ?? null,
        changes,
      },
      { transaction },
    );
  }
}

export const auditService = new AuditService();

export interface ListAuditLogsInput extends AuditLogFilters {
  page: number;
  limit: number;
}

/** Read side of the audit trail (ADMIN only at the route level). */
export const listAuditLogs = async (
  input: ListAuditLogsInput,
  repository: AuditLogRepository = auditLogRepository,
): Promise<{ entries: unknown[]; pagination: Pagination }> => {
  const { page, limit, ...filters } = input;
  const { rows, count } = await repository.findPage({
    ...filters,
    offset: (page - 1) * limit,
    limit,
  });
  return {
    entries: rows.map((row) => row.get({ plain: true })),
    pagination: { page, limit, totalItems: count, totalPages: Math.ceil(count / limit) },
  };
};
