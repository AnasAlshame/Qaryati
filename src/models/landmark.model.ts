import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { SourceReference } from '../interfaces/source-reference.interface';
import type { Village } from './village.model';

/** Physical, locatable places. Cultural practices belong in HeritageItem instead. */
export const LANDMARK_TYPES = [
  'ARCHAEOLOGICAL_SITE',
  'TRADITIONAL_BUILDING',
  'SPRING',
  'RELIGIOUS_SITE',
  'VIEWPOINT',
  'OTHER',
] as const;

export class Landmark extends Model<
  InferAttributes<Landmark>,
  InferCreationAttributes<Landmark>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare type: (typeof LANDMARK_TYPES)[number];
  declare name: string;
  declare description: string | null;
  declare historicalPeriod: string | null;
  // PostgreSQL DECIMAL values are returned as strings by `pg`.
  declare latitude: string | number | null;
  declare longitude: string | number | null;
  declare sources: CreationOptional<SourceReference[]>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare village?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof Landmark {
    Landmark.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        villageId: { type: DataTypes.UUID, allowNull: false },
        type: { type: DataTypes.ENUM(...LANDMARK_TYPES), allowNull: false },
        name: {
          type: DataTypes.STRING(255),
          allowNull: false,
          validate: { notEmpty: true },
        },
        description: { type: DataTypes.TEXT, allowNull: true },
        historicalPeriod: { type: DataTypes.STRING(255), allowNull: true },
        latitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
        longitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
        sources: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'Landmark',
        tableName: 'landmarks',
        underscored: true,
        timestamps: true,
      },
    );

    return Landmark;
  }
}
