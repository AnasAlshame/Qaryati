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

export class AuditLogRepository {
  private initializeModels(): void {
    initializeModels(sequelize);
  }

  create(values: AuditLogValues, options: { transaction: Transaction }) {
    this.initializeModels();
    return AuditLog.create(values, options);
  }
}

export const auditLogRepository = new AuditLogRepository();
