
import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { Role } from './role.model';

export class User extends Model<
  InferAttributes<User>,
  InferCreationAttributes<User>
> {
  declare id: CreationOptional<string>;
  declare email: string;
  declare passwordHash: string;
  declare roleId: string;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare role?: NonAttribute<Role>;

  static initModel(sequelize: Sequelize): typeof User {
    User.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        email: {
          type: DataTypes.STRING(254),
          allowNull: false,
          validate: {
            isEmail: true,
            notEmpty: true,
          },
        },
        passwordHash: {
          type: DataTypes.STRING(255),
          allowNull: false,
        },
        roleId: {
          type: DataTypes.UUID,
          allowNull: false,
        },
        isActive: {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: true,
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'User',
        tableName: 'users',
        underscored: true,
        timestamps: true,

        defaultScope: {
          attributes: {
            exclude: ['passwordHash'],
          },
        },

        scopes: {
          withPasswordHash: {
            attributes: [
              'id',
              'email',
              'passwordHash',
              'roleId',
              'isActive',
              'createdAt',
              'updatedAt',
            ],
          },
        },

        indexes: [
          {
            name: 'users_email_unique_idx',
            unique: true,
            fields: ['email'],
          },
          {
            name: 'users_role_id_idx',
            fields: ['role_id'],
          },
        ],
      },
    );

    return User;
  }
}
