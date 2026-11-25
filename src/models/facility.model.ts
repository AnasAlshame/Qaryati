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

export const FACILITY_CATEGORIES = [
  'EDUCATION',
  'HEALTHCARE',
  'RELIGIOUS',
  'GOVERNMENT',
  'COMMUNITY',
  'CULTURAL',
  'SPORTS',
  'TRANSPORT',
  'UTILITIES',
  'OTHER',
] as const;

export type FacilityCategory =
  (typeof FACILITY_CATEGORIES)[number];

export class Facility extends Model<
  InferAttributes<Facility>,
  InferCreationAttributes<Facility>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare nameAr: string;
  declare nameEn: string | null;
  declare category: FacilityCategory;
  declare description: string | null;
  declare addressAr: string | null;
  declare contactPhone: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;

  declare village?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof Facility {
    Facility.init(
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
        category: {
          type: DataTypes.STRING(32),
          allowNull: false,
          validate: {
            isIn: [Array.from(FACILITY_CATEGORIES)],
          },
        },
        description: {
          type: DataTypes.TEXT,
          allowNull: true,
        },
        addressAr: {
          type: DataTypes.STRING(255),
          allowNull: true,
        },
        contactPhone: {
          type: DataTypes.STRING(30),
          allowNull: true,
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'Facility',
        tableName: 'facilities',
        underscored: true,
        timestamps: true,
        indexes: [
          {
            name: 'facilities_village_id_idx',
            fields: ['village_id'],
          },
          {
            name: 'facilities_village_category_idx',
            fields: ['village_id', 'category'],
          },
        ],
      },
    );

    return Facility;
  }
}
