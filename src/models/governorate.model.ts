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

export class Governorate extends Model<
  InferAttributes<Governorate>,
  InferCreationAttributes<Governorate>
> {
  declare id: CreationOptional<string>;
  declare nameAr: string;
  declare nameEn: string;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
  declare villages?: NonAttribute<Village[]>;

  static initModel(sequelize: Sequelize): typeof Governorate {
    Governorate.init(
      {
        id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true,
          allowNull: false,
        },
        nameAr: {
          type: DataTypes.STRING(150),
          allowNull: false,
          unique: true,
          validate: { notEmpty: true },
        },
        nameEn: {
          type: DataTypes.STRING(150),
          allowNull: false,
          unique: true,
          validate: { notEmpty: true },
        },
        createdAt: DataTypes.DATE,
        updatedAt: DataTypes.DATE,
      },
      {
        sequelize,
        modelName: 'Governorate',
        tableName: 'governorates',
        underscored: true,
        timestamps: true,
      },
    );

    return Governorate;
  }
}
