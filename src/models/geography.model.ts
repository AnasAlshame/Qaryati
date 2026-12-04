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

export const COORDINATE_SOURCES = ['MANUAL', 'GEOCODING_PROVIDER'] as const;

export type CoordinateSource = (typeof COORDINATE_SOURCES)[number];

export class Geography extends Model<
  InferAttributes<Geography>,
  InferCreationAttributes<Geography>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare latitude: number;
  declare longitude: number;
  declare locationDescription: string | null;
  declare elevationMeters: number | null;
  declare areaKm2: number | null;
  declare coordinatesSource: CreationOptional<CoordinateSource>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare village?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof Geography {
    Geography.init(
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
        // DOUBLE (not DECIMAL) so the pg driver returns JS numbers, not strings.
        latitude: {
          type: DataTypes.DOUBLE,
          allowNull: false,
          validate: { min: -90, max: 90 },
        },
        longitude: {
          type: DataTypes.DOUBLE,
          allowNull: false,
          validate: { min: -180, max: 180 },
        },
        locationDescription: {
          type: DataTypes.TEXT,
          allowNull: true,
        },
        // Negative values are valid (e.g. Jordan Valley / Dead Sea area).
        elevationMeters: {
          type: DataTypes.DOUBLE,
          allowNull: true,
          validate: { min: -500, max: 3000 },
        },
        areaKm2: {
          type: DataTypes.DOUBLE,
          allowNull: true,
          validate: { min: 0 },
        },
        coordinatesSource: {
          type: DataTypes.ENUM(...COORDINATE_SOURCES),
          allowNull: false,
          defaultValue: 'MANUAL',
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'Geography',
        tableName: 'geographies',
        underscored: true,
        timestamps: true,
        indexes: [
          {
            unique: true,
            fields: ['village_id'],
            name: 'geographies_village_id_unique',
          },
        ],
      },
    );

    return Geography;
  }
}
