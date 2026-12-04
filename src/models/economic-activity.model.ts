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

export const ECONOMIC_SECTORS = [
  'AGRICULTURE',
  'CRAFTS',
  'INDUSTRY',
  'TRADE',
  'TOURISM',
  'SERVICES',
  'OTHER',
] as const;

export type EconomicSector =
  (typeof ECONOMIC_SECTORS)[number];

export class EconomicActivity extends Model<
  InferAttributes<EconomicActivity>,
  InferCreationAttributes<EconomicActivity>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare nameAr: string;
  declare nameEn: string | null;
  declare sector: EconomicSector;
  declare description: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare village?: NonAttribute<Village>;

  static initModel(
    sequelize: Sequelize,
  ): typeof EconomicActivity {
    EconomicActivity.init(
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
        nameAr: {
          type: DataTypes.STRING(150),
          allowNull: false,
          validate: {
            notEmpty: true,
          },
        },
        nameEn: {
          type: DataTypes.STRING(150),
          allowNull: true,
        },
        sector: {
          type: DataTypes.STRING(32),
          allowNull: false,
          validate: {
            isIn: [Array.from(ECONOMIC_SECTORS)],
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
        modelName: 'EconomicActivity',
        tableName: 'economic_activities',
        underscored: true,
        timestamps: true,
        indexes: [
          {
            name: 'economic_activities_village_id_idx',
            fields: ['village_id'],
          },
          {
            name: 'economic_activities_village_sector_idx',
            fields: ['village_id', 'sector'],
          },
        ],
      },
    );

    return EconomicActivity;
  }
}
