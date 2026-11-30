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

export class HistoricalOverview extends Model<
  InferAttributes<HistoricalOverview>,
  InferCreationAttributes<HistoricalOverview>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare revision: number;
  declare summary: string;
  declare sources: CreationOptional<SourceReference[]>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare village?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof HistoricalOverview {
    HistoricalOverview.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        villageId: { type: DataTypes.UUID, allowNull: false },
        revision: {
          type: DataTypes.INTEGER,
          allowNull: false,
          validate: { min: 1 },
        },
        summary: {
          type: DataTypes.TEXT,
          allowNull: false,
          validate: { notEmpty: true },
        },
        sources: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'HistoricalOverview',
        tableName: 'historical_overviews',
        underscored: true,
        timestamps: true,
        indexes: [
          {
            unique: true,
            fields: ['village_id', 'revision'],
            name: 'historical_overviews_village_revision_unique',
          },
        ],
      },
    );

    return HistoricalOverview;
  }
}
