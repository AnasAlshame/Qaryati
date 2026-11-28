import {
  CreationOptional,
  DataTypes,
  InferAttributes,
  InferCreationAttributes,
  Model,
  NonAttribute,
  Sequelize,
} from 'sequelize';
import type { PopulationRecord } from './population-record.model';

export class Source extends Model<InferAttributes<Source>, InferCreationAttributes<Source>> {
  declare id: CreationOptional<string>;
  declare title: string;
  declare url: string | null;
  declare reference: string | null;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare populationRecords?: NonAttribute<PopulationRecord[]>;

  static initModel(sequelize: Sequelize): typeof Source {
    return Source.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        title: { type: DataTypes.STRING(255), allowNull: false },
        url: { type: DataTypes.TEXT, allowNull: true },
        reference: { type: DataTypes.TEXT, allowNull: true },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      { sequelize, modelName: 'Source', tableName: 'sources', underscored: true },
    );
  }
}
