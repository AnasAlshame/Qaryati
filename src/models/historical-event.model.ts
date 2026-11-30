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

export const HISTORICAL_EVENT_CERTAINTY = ['CONFIRMED', 'PROBABLE', 'DISPUTED'] as const;

export class HistoricalEvent extends Model<
  InferAttributes<HistoricalEvent>,
  InferCreationAttributes<HistoricalEvent>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare title: string;
  declare description: string | null;
  declare startYear: number;
  declare startMonth: number | null;
  declare startDay: number | null;
  declare endYear: number | null;
  declare endMonth: number | null;
  declare endDay: number | null;
  declare isApproximate: CreationOptional<boolean>;
  declare certainty: CreationOptional<(typeof HISTORICAL_EVENT_CERTAINTY)[number]>;
  declare sources: CreationOptional<SourceReference[]>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare village?: NonAttribute<Village>;

  static initModel(sequelize: Sequelize): typeof HistoricalEvent {
    HistoricalEvent.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        villageId: { type: DataTypes.UUID, allowNull: false },
        title: {
          type: DataTypes.STRING(255),
          allowNull: false,
          validate: { notEmpty: true },
        },
        description: { type: DataTypes.TEXT, allowNull: true },
        startYear: { type: DataTypes.INTEGER, allowNull: false },
        startMonth: { type: DataTypes.SMALLINT, allowNull: true },
        startDay: { type: DataTypes.SMALLINT, allowNull: true },
        endYear: { type: DataTypes.INTEGER, allowNull: true },
        endMonth: { type: DataTypes.SMALLINT, allowNull: true },
        endDay: { type: DataTypes.SMALLINT, allowNull: true },
        isApproximate: {
          type: DataTypes.BOOLEAN,
          allowNull: false,
          defaultValue: false,
        },
        certainty: {
          type: DataTypes.ENUM(...HISTORICAL_EVENT_CERTAINTY),
          allowNull: false,
          defaultValue: 'PROBABLE',
        },
        sources: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'HistoricalEvent',
        tableName: 'historical_events',
        underscored: true,
        timestamps: true,
        indexes: [
          {
            fields: ['village_id', 'start_year', 'start_month', 'start_day'],
            name: 'historical_events_village_timeline_idx',
          },
        ],
      },
    );

    return HistoricalEvent;
  }
}
