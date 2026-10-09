import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { Village } from './village.model';

export const VILLAGE_NAME_TYPES = [
  'CURRENT',
  'ALTERNATIVE',
  'TRANSLITERATION',
  'FORMER',
  'HISTORICAL',
] as const;

export type VillageNameType = (typeof VILLAGE_NAME_TYPES)[number];

export class VillageName extends Model<
  InferAttributes<VillageName>,
  InferCreationAttributes<VillageName>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare name: string;
  declare language: string;
  declare type: VillageNameType;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare village?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof VillageName {
    VillageName.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        villageId: {
          type: DataTypes.UUID,
          allowNull: false,
        },
        name: {
          type: DataTypes.STRING(255),
          allowNull: false,
          validate: { notEmpty: true },
        },
        language: {
          type: DataTypes.STRING(10),
          allowNull: false,
          validate: {
            notEmpty: true,
            is: /^[a-z]{2,3}(?:-[A-Za-z0-9]+)*$/,
          },
        },
        type: {
          type: DataTypes.ENUM(...VILLAGE_NAME_TYPES),
          allowNull: false,
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'VillageName',
        tableName: 'village_names',
        underscored: true,
        timestamps: true,
        indexes: [
          { fields: ['village_id'] },
          { fields: ['village_id', 'type'] },
          {
            unique: true,
            fields: ['village_id', 'language'],
            where: { type: 'CURRENT' },
            name: 'village_names_one_current_per_language',
          },
        ],
      },
    );

    return VillageName;
  }
}
