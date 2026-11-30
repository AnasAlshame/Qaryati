import type { Transaction } from 'sequelize';
import { sequelize } from '../config/database';
import type { AuditAction } from '../interfaces/audit.interface';
import { AuditLog, initializeModels } from '../models';

export interface AuditLogValues {
  actorId: string;
  actorRole: string | null;
  action: AuditAction;
  entityType: string;
  entityId: string;
  villageId: string | null;
  changes: Record<string, unknown>;
}

export interface AuditLogFilters {
  entityType?: string;
  entityId?: string;
  villageId?: string;
  actorId?: string;
  action?: AuditAction;
}

export class AuditLogRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  create(values: AuditLogValues, options: { transaction: Transaction }) {
    this.initializeModels();
    return AuditLog.create(values, options);
  }

  /** Read-only query; the table itself rejects UPDATE and DELETE. */
  findPage(filters: AuditLogFilters & { offset: number; limit: number }) {
    this.initializeModels();
    const { offset, limit, ...criteria } = filters;
    const where = Object.fromEntries(
      Object.entries(criteria).filter(([, value]) => value !== undefined),
    );
    return AuditLog.findAndCountAll({
      where,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      offset,
      limit,
    });
  }
}

export const auditLogRepository = new AuditLogRepository();
