import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { Source } from './source.model';
import type { Village } from './village.model';

export class PopulationRecord extends Model<
  InferAttributes<PopulationRecord>,
  InferCreationAttributes<PopulationRecord>
> {
  declare id: CreationOptional<string>;
  declare villageId: string;
  declare sourceId: string;
  declare year: number;
  declare population: number;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare village?: NonAttribute<Village>;
  declare source?: NonAttribute<Source>;

  static initModel(sequelize: Sequelize): typeof PopulationRecord {
    return PopulationRecord.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        villageId: { type: DataTypes.UUID, allowNull: false },
        sourceId: { type: DataTypes.UUID, allowNull: false },
        year: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 1 } },
        population: { type: DataTypes.INTEGER, allowNull: false, validate: { min: 0 } },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'PopulationRecord',
        tableName: 'population_records',
        underscored: true,
      },
    );
  }
}
