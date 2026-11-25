
import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { User } from './user.model';

export const ROLE_CODES = [
  'ADMIN',
  'EDITOR',
  'VIEWER',
] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

export class Role extends Model<
  InferAttributes<Role>,
  InferCreationAttributes<Role>
> {
  declare id: CreationOptional<string>;
  declare code: RoleCode;
  declare description: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare users?: NonAttribute<User[]>;

  static initModel(sequelize: Sequelize): typeof Role {
    Role.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        code: {
          type: DataTypes.STRING(32),
          allowNull: false,
          unique: true,
          validate: {
            isIn: [Array.from(ROLE_CODES)],
          },
        },
        description: {
          type: DataTypes.TEXT,
          allowNull: true,
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'Role',
        tableName: 'roles',
        underscored: true,
        timestamps: true,
        indexes: [
          {
            name: 'roles_code_unique_idx',
            unique: true,
            fields: ['code'],
          },
        ],
      },
    );

    return Role;
  }
}
