import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { Governorate } from './governorate.model';

export const LOCAL_AUTHORITY_TYPES = [
  'MUNICIPALITY',
  'VILLAGE_COUNCIL',
  'LOCAL_COUNCIL',
  'JOINT_SERVICES_COUNCIL',
  'PROJECTS_COMMITTEE',
] as const;

export type LocalAuthorityType = (typeof LOCAL_AUTHORITY_TYPES)[number];

/** A municipal or local governing body within a governorate. */
export class LocalAuthority extends Model<
  InferAttributes<LocalAuthority>,
  InferCreationAttributes<LocalAuthority>
> {
  declare id: CreationOptional<string>;
  declare governorateId: string;
  declare nameAr: string;
  declare nameEn: string | null;
  declare authorityType: LocalAuthorityType;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare governorate?: NonAttribute<Governorate>;

  static initModel(sequelize: Sequelize): typeof LocalAuthority {
    LocalAuthority.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        governorateId: { type: DataTypes.UUID, allowNull: false },
        nameAr: { type: DataTypes.STRING(255), allowNull: false },
        nameEn: { type: DataTypes.STRING(255), allowNull: true },
        authorityType: {
          type: DataTypes.STRING(32),
          allowNull: false,
          validate: { isIn: [LOCAL_AUTHORITY_TYPES as unknown as string[]] },
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'LocalAuthority',
        tableName: 'local_authorities',
        underscored: true,
        timestamps: true,
      },
    );
    return LocalAuthority;
  }
}
