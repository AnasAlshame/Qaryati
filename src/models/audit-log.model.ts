import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  Sequelize,
} from 'sequelize';
import { AUDIT_ACTIONS, type AuditAction } from '../interfaces/audit.interface';

export class AuditLog extends Model<
  InferAttributes<AuditLog>,
  InferCreationAttributes<AuditLog>
> {
  declare id: CreationOptional<string>;
  declare actorId: string;
  declare actorRole: string | null;
  declare action: AuditAction;
  declare entityType: string;
  declare entityId: string;
  declare villageId: string | null;
  declare changes: Record<string, unknown>;
  declare createdAt: CreationOptional<Date>;

  static initModel(sequelize: Sequelize): typeof AuditLog {
    AuditLog.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        actorId: {
          type: DataTypes.STRING(64),
          allowNull: false,
          validate: { notEmpty: true },
        },
        actorRole: { type: DataTypes.STRING(50), allowNull: true },
        action: { type: DataTypes.ENUM(...AUDIT_ACTIONS), allowNull: false },
        entityType: {
          type: DataTypes.STRING(100),
          allowNull: false,
          validate: { notEmpty: true },
        },
        entityId: {
          type: DataTypes.STRING(64),
          allowNull: false,
          validate: { notEmpty: true },
        },
        villageId: { type: DataTypes.UUID, allowNull: true },
        changes: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
        createdAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'AuditLog',
        tableName: 'audit_logs',
        underscored: true,
        timestamps: true,
        updatedAt: false,
      },
    );

    return AuditLog;
  }
}
