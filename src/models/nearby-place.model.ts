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

export const NEARBY_PLACE_TYPES = ['VILLAGE', 'CITY', 'OTHER'] as const;
export const NEARBY_PLACE_SOURCES = ['MANUAL', 'EXTERNAL_API'] as const;

export type NearbyPlaceType = (typeof NEARBY_PLACE_TYPES)[number];
export type NearbyPlaceSource = (typeof NEARBY_PLACE_SOURCES)[number];

export class NearbyPlace extends Model<
  InferAttributes<NearbyPlace>,
  InferCreationAttributes<NearbyPlace>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  // Set only when the nearby place is itself a village stored in this system.
  declare relatedVillageId: string | null;
  declare name: string;
  declare type: NearbyPlaceType;
  declare distanceKm: number | null;
  declare source: CreationOptional<NearbyPlaceSource>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare village?: NonAttribute<Village>;
  declare relatedVillage?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof NearbyPlace {
    NearbyPlace.init(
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
        relatedVillageId: {
          type: DataTypes.UUID,
          allowNull: true,
        },
        name: {
          type: DataTypes.STRING(255),
          allowNull: false,
          validate: { notEmpty: true },
        },
        type: {
          type: DataTypes.ENUM(...NEARBY_PLACE_TYPES),
          allowNull: false,
        },
        distanceKm: {
          type: DataTypes.DOUBLE,
          allowNull: true,
          validate: { min: 0 },
        },
        source: {
          type: DataTypes.ENUM(...NEARBY_PLACE_SOURCES),
          allowNull: false,
          defaultValue: 'MANUAL',
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'NearbyPlace',
        tableName: 'nearby_places',
        underscored: true,
        timestamps: true,
        indexes: [
          { fields: ['village_id'] },
          { fields: ['related_village_id'] },
          {
            unique: true,
            fields: ['village_id', 'name', 'type'],
            name: 'nearby_places_unique_per_village',
          },
        ],
      },
    );

    return NearbyPlace;
  }
}
